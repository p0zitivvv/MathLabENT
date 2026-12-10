-- MathLab ENT 2026: Secure Device-Based Key Authentication Schema
-- Run this migration in Supabase SQL Editor or via Supabase CLI

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Activation Keys
CREATE TABLE IF NOT EXISTS public.activation_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  key_hint text NOT NULL,
  status text NOT NULL DEFAULT 'UNUSED' CHECK (status IN ('UNUSED', 'ACTIVATED', 'REVOKED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz NULL,
  device_id uuid NULL,
  revoked_at timestamptz NULL,
  note text NULL
);

CREATE INDEX IF NOT EXISTS idx_activation_keys_status ON public.activation_keys(status);
CREATE INDEX IF NOT EXISTS idx_activation_keys_created_at ON public.activation_keys(created_at DESC);

-- 2. Registered Devices (WebAuthn Passkeys)
CREATE TABLE IF NOT EXISTS public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activation_key_id uuid NOT NULL UNIQUE REFERENCES public.activation_keys(id) ON DELETE CASCADE,
  credential_id text NOT NULL UNIQUE,
  public_key text NOT NULL,
  counter bigint NOT NULL DEFAULT 0,
  transports text[] NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  device_label text NOT NULL DEFAULT 'Зарегистрированное устройство'
);

CREATE INDEX IF NOT EXISTS idx_devices_credential_id ON public.devices(credential_id);

-- Link activation_keys.device_id -> devices.id
ALTER TABLE public.activation_keys
  DROP CONSTRAINT IF EXISTS fk_activation_keys_device;

ALTER TABLE public.activation_keys
  ADD CONSTRAINT fk_activation_keys_device
  FOREIGN KEY (device_id) REFERENCES public.devices(id) ON DELETE SET NULL;

-- 3. User Sessions (HttpOnly Cookie backed, token stored ONLY as HMAC-SHA256 hash)
CREATE TABLE IF NOT EXISTS public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  activation_key_id uuid NOT NULL REFERENCES public.activation_keys(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON public.sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_device_id ON public.sessions(device_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON public.sessions(expires_at);

-- 4. Admin Users
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Admin Sessions
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_token_hash ON public.admin_sessions(token_hash);

-- 6. Single-use WebAuthn Challenges
CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('registration', 'authentication')),
  activation_key_id uuid NULL REFERENCES public.activation_keys(id) ON DELETE CASCADE,
  webauthn_user_id text NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expires ON public.webauthn_challenges(expires_at);

-- 7. Server-side Rate Limiting Buckets
CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  bucket_key text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 1,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz NULL
);

-- 8. Admin Audit Logs (without secrets)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NULL REFERENCES public.admin_users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_id text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs(created_at DESC);

-- Enable strict Row Level Security on ALL tables (no public/anon access)
ALTER TABLE public.activation_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Atomic single-use challenge consumption (prevents replay attacks)
CREATE OR REPLACE FUNCTION public.consume_webauthn_challenge(
  p_challenge text,
  p_purpose text
)
RETURNS TABLE (
  id uuid,
  challenge text,
  purpose text,
  activation_key_id uuid,
  webauthn_user_id text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.webauthn_challenges wc
  SET used_at = now()
  WHERE wc.challenge = p_challenge
    AND wc.purpose = p_purpose
    AND wc.used_at IS NULL
    AND wc.expires_at > now()
  RETURNING wc.id, wc.challenge, wc.purpose, wc.activation_key_id, wc.webauthn_user_id;
END;
$$;

-- Atomic key activation + device binding (prevents concurrent double-activation race conditions)
CREATE OR REPLACE FUNCTION public.activate_key_and_bind_device(
  p_activation_key_id uuid,
  p_credential_id text,
  p_public_key text,
  p_counter bigint,
  p_transports text[],
  p_device_label text
)
RETURNS TABLE (
  ok boolean,
  error_code text,
  device_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_key_status text;
  v_device_id uuid;
BEGIN
  SELECT status INTO v_key_status
  FROM public.activation_keys
  WHERE id = p_activation_key_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'INVALID_KEY'::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_key_status = 'REVOKED' THEN
    RETURN QUERY SELECT false, 'KEY_REVOKED'::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_key_status <> 'UNUSED' THEN
    RETURN QUERY SELECT false, 'KEY_ALREADY_USED'::text, NULL::uuid;
    RETURN;
  END IF;

  INSERT INTO public.devices (
    activation_key_id,
    credential_id,
    public_key,
    counter,
    transports,
    device_label
  ) VALUES (
    p_activation_key_id,
    p_credential_id,
    p_public_key,
    p_counter,
    p_transports,
    COALESCE(NULLIF(p_device_label, ''), 'Зарегистрированное устройство')
  )
  RETURNING id INTO v_device_id;

  UPDATE public.activation_keys
  SET status = 'ACTIVATED',
      activated_at = now(),
      device_id = v_device_id
  WHERE id = p_activation_key_id;

  RETURN QUERY SELECT true, NULL::text, v_device_id;
EXCEPTION
  WHEN unique_violation THEN
    RETURN QUERY SELECT false, 'KEY_ALREADY_USED'::text, NULL::uuid;
END;
$$;

-- Atomic device binding reset by admin (revokes existing sessions & resets key to UNUSED)
CREATE OR REPLACE FUNCTION public.admin_reset_key_device(
  p_activation_key_id uuid
)
RETURNS TABLE (
  ok boolean,
  error_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status
  FROM public.activation_keys
  WHERE id = p_activation_key_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'NOT_FOUND'::text;
    RETURN;
  END IF;

  IF v_status = 'REVOKED' THEN
    RETURN QUERY SELECT false, 'KEY_REVOKED'::text;
    RETURN;
  END IF;

  UPDATE public.sessions
  SET revoked_at = now()
  WHERE activation_key_id = p_activation_key_id
    AND revoked_at IS NULL;

  UPDATE public.activation_keys
  SET device_id = NULL,
      activated_at = NULL,
      status = 'UNUSED'
  WHERE id = p_activation_key_id;

  DELETE FROM public.devices
  WHERE activation_key_id = p_activation_key_id;

  RETURN QUERY SELECT true, NULL::text;
END;
$$;

-- Atomic rate limit check & increment
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_block_seconds integer
)
RETURNS TABLE (
  allowed boolean,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.auth_rate_limits%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.auth_rate_limits
  WHERE bucket_key = p_bucket_key
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.auth_rate_limits (bucket_key, attempts, window_started_at, blocked_until)
    VALUES (p_bucket_key, 1, v_now, NULL);
    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  IF v_row.blocked_until IS NOT NULL AND v_row.blocked_until > v_now THEN
    RETURN QUERY SELECT false, CEIL(EXTRACT(EPOCH FROM (v_row.blocked_until - v_now)))::integer;
    RETURN;
  END IF;

  IF v_row.window_started_at + make_interval(secs => p_window_seconds) <= v_now THEN
    UPDATE public.auth_rate_limits
    SET attempts = 1,
        window_started_at = v_now,
        blocked_until = NULL
    WHERE bucket_key = p_bucket_key;
    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  IF v_row.attempts >= p_max_attempts THEN
    UPDATE public.auth_rate_limits
    SET attempts = v_row.attempts + 1,
        blocked_until = v_now + make_interval(secs => p_block_seconds)
    WHERE bucket_key = p_bucket_key;
    RETURN QUERY SELECT false, p_block_seconds;
    RETURN;
  END IF;

  UPDATE public.auth_rate_limits
  SET attempts = v_row.attempts + 1
  WHERE bucket_key = p_bucket_key;

  RETURN QUERY SELECT true, 0;
END;
$$;
