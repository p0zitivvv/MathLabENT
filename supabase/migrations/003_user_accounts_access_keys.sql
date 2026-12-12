-- 003_user_accounts_access_keys.sql
--
-- Adds account-based user access on top of the existing device (WebAuthn)
-- system. Existing tables activation_keys / devices / sessions are untouched.
--
-- Safe to re-run. Does not drop tables or user data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Public profile mirror for Supabase Auth users (needed for joins/search)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles (lower(email));

-- 2. Access keys (format ML-XXXX-XXXX-XXXX, only HMAC hash is stored)
CREATE TABLE IF NOT EXISTS public.access_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  key_hint text NOT NULL,
  status text NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'activated', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz NULL,
  activated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  expires_at timestamptz NULL,
  revoked_at timestamptz NULL,
  created_by uuid NULL REFERENCES public.admin_users(id) ON DELETE SET NULL,
  note text NULL
);

CREATE INDEX IF NOT EXISTS idx_access_keys_status ON public.access_keys(status);
CREATE INDEX IF NOT EXISTS idx_access_keys_created_at ON public.access_keys(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_access_keys_activated_by ON public.access_keys(activated_by);

-- 3. Per-account access grants
CREATE TABLE IF NOT EXISTS public.user_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  access_key_id uuid NOT NULL UNIQUE REFERENCES public.access_keys(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  activated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NULL,
  revoked_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_user_access_user_id ON public.user_access(user_id);
CREATE INDEX IF NOT EXISTS idx_user_access_status ON public.user_access(status);
CREATE INDEX IF NOT EXISTS idx_user_access_user_status ON public.user_access(user_id, status);

-- 4. Audit trail for activations and revocations
CREATE TABLE IF NOT EXISTS public.activation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  access_key_id uuid NULL REFERENCES public.access_keys(id) ON DELETE SET NULL,
  action text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activation_logs_created_at ON public.activation_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activation_logs_user_id ON public.activation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activation_logs_access_key_id ON public.activation_logs(access_key_id);

-- 5. Keep user_profiles in sync with Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email IS NOT NULL THEN
    INSERT INTO public.user_profiles (id, email)
    VALUES (NEW.id, lower(NEW.email))
    ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

-- 6. Row Level Security
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activation_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_profiles_select_own ON public.user_profiles;
CREATE POLICY user_profiles_select_own
  ON public.user_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS user_access_select_own ON public.user_access;
CREATE POLICY user_access_select_own
  ON public.user_access FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS activation_logs_select_own ON public.activation_logs;
CREATE POLICY activation_logs_select_own
  ON public.activation_logs FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- access_keys intentionally has NO policies: only the service role can read
-- or change keys. Users may only read their own access status via user_access.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT ON public.user_profiles, public.user_access, public.activation_logs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_profiles, public.user_access, public.activation_logs
  FROM authenticated;
REVOKE ALL ON public.access_keys FROM anon, authenticated;
REVOKE ALL ON public.activation_logs FROM anon;
REVOKE ALL ON public.user_access FROM anon;
REVOKE ALL ON public.user_profiles FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_profiles, public.access_keys, public.user_access, public.activation_logs TO service_role;

-- 7. Atomic key activation. Called only by the server (service_role) after
-- verifying the Supabase Auth session. Row lock guarantees one winner when
-- two users submit the same key concurrently.
CREATE OR REPLACE FUNCTION public.activate_access_key(
  p_key_hash text,
  p_user_id uuid
)
RETURNS TABLE (
  ok boolean,
  error_code text,
  access_id uuid,
  access_expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_key public.access_keys%ROWTYPE;
  v_access_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_key_hash IS NULL OR length(p_key_hash) < 32 THEN
    RETURN QUERY SELECT false, 'INVALID_KEY'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = p_user_id) THEN
    RETURN QUERY SELECT false, 'UNAUTHORIZED'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT * INTO v_key
  FROM public.access_keys
  WHERE key_hash = p_key_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'INVALID_KEY'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_key.status = 'revoked' THEN
    RETURN QUERY SELECT false, 'KEY_REVOKED'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_key.status = 'activated' THEN
    RETURN QUERY SELECT false, 'KEY_ALREADY_ACTIVATED'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_key.expires_at IS NOT NULL AND v_key.expires_at <= now() THEN
    RETURN QUERY SELECT false, 'KEY_EXPIRED'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;

  INSERT INTO public.user_access (user_id, access_key_id, status, activated_at, expires_at)
  VALUES (p_user_id, v_key.id, 'active', now(), v_key.expires_at)
  RETURNING id INTO v_access_id;

  UPDATE public.access_keys
  SET status = 'activated',
      activated_at = now(),
      activated_by = p_user_id
  WHERE id = v_key.id;

  INSERT INTO public.activation_logs (user_id, access_key_id, action)
  VALUES (p_user_id, v_key.id, 'activated');

  RETURN QUERY SELECT true, NULL::text, v_access_id, v_key.expires_at;
EXCEPTION
  WHEN unique_violation THEN
    RETURN QUERY SELECT false, 'KEY_ALREADY_ACTIVATED'::text, NULL::uuid, NULL::timestamptz;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_access_key(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.activate_access_key(text, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_access_key(text, uuid) TO service_role;

-- 8. Atomic revocation. Revokes the key and all grants created from it.
CREATE OR REPLACE FUNCTION public.revoke_access_key(
  p_access_key_id uuid,
  p_admin_id uuid
)
RETURNS TABLE (
  ok boolean,
  error_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_key public.access_keys%ROWTYPE;
BEGIN
  IF p_access_key_id IS NULL THEN
    RETURN QUERY SELECT false, 'NOT_FOUND'::text;
    RETURN;
  END IF;

  SELECT * INTO v_key
  FROM public.access_keys
  WHERE id = p_access_key_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'NOT_FOUND'::text;
    RETURN;
  END IF;

  IF v_key.status = 'revoked' THEN
    RETURN QUERY SELECT true, NULL::text;
    RETURN;
  END IF;

  UPDATE public.access_keys
  SET status = 'revoked',
      revoked_at = now()
  WHERE id = v_key.id;

  UPDATE public.user_access
  SET status = 'revoked',
      revoked_at = now()
  WHERE access_key_id = v_key.id
    AND status = 'active';

  INSERT INTO public.activation_logs (user_id, access_key_id, action, metadata)
  VALUES (
    v_key.activated_by,
    v_key.id,
    'revoked',
    jsonb_build_object('admin_id', p_admin_id)
  );

  RETURN QUERY SELECT true, NULL::text;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_access_key(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.revoke_access_key(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_access_key(uuid, uuid) TO service_role;

-- 9. Harden legacy SECURITY DEFINER RPCs from migration 001. They are only
-- called by the server with the service_role key; anon/authenticated must not
-- be able to invoke them directly through PostgREST.
REVOKE ALL ON FUNCTION public.consume_webauthn_challenge(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.activate_key_and_bind_device(uuid, text, text, bigint, text[], text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_reset_key_device(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer, integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.consume_webauthn_challenge(text, text) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.activate_key_and_bind_device(uuid, text, text, bigint, text[], text) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_reset_key_device(uuid) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer, integer) FROM anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_webauthn_challenge(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_key_and_bind_device(uuid, text, text, bigint, text[], text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_key_device(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer, integer) TO service_role;

NOTIFY pgrst, 'reload schema';
