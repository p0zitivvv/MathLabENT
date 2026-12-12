-- 002_fix_service_role_grants_and_bootstrap.sql
--
-- Problem:
--   The API server connects with the Supabase secret key (service_role).
--   On this project service_role had no table privileges, so every request
--   failed with PostgREST error 42501 "permission denied for table ...".
--   GET /api/admin/auth ignored that error and reported needsBootstrap=true,
--   while POST /api/admin/auth failed during INSERT and returned HTTP 500.
--
-- Fix:
--   1. Grant the server-side role access to the existing tables (RLS stays enabled).
--   2. Add an atomic bootstrap function that serializes concurrent first-admin
--      creation and can never create a second administrator via bootstrap.
--
-- Safe to re-run. Does not drop tables or user data.

GRANT USAGE ON SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO service_role;

CREATE OR REPLACE FUNCTION public.bootstrap_first_admin(
  p_username text,
  p_password_hash text
)
RETURNS TABLE (
  ok boolean,
  error_code text,
  admin_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_username text := btrim(COALESCE(p_username, ''));
  v_admin_id uuid;
  v_count integer;
BEGIN
  IF length(v_username) < 3 OR length(v_username) > 64 THEN
    RETURN QUERY SELECT false, 'INVALID_USERNAME'::text, NULL::uuid;
    RETURN;
  END IF;

  IF p_password_hash IS NULL OR p_password_hash !~ '^[0-9a-f]{32}:[0-9a-f]{128}$' THEN
    RETURN QUERY SELECT false, 'INVALID_PASSWORD_HASH'::text, NULL::uuid;
    RETURN;
  END IF;

  -- Serializes concurrent bootstrap requests for the duration of the transaction.
  PERFORM pg_advisory_xact_lock(hashtext('public.admin_users.bootstrap')::bigint);

  SELECT count(*) INTO v_count FROM public.admin_users;
  IF v_count > 0 THEN
    RETURN QUERY SELECT false, 'ALREADY_BOOTSTRAPPED'::text, NULL::uuid;
    RETURN;
  END IF;

  INSERT INTO public.admin_users (username, password_hash, role)
  VALUES (v_username, p_password_hash, 'superadmin')
  RETURNING id INTO v_admin_id;

  RETURN QUERY SELECT true, NULL::text, v_admin_id;
EXCEPTION
  WHEN unique_violation THEN
    RETURN QUERY SELECT false, 'ALREADY_BOOTSTRAPPED'::text, NULL::uuid;
END;
$$;

-- Only the server-side secret key may call this function.
-- Without the revoke, anon/authenticated could call it directly via PostgREST
-- and bypass the bootstrap secret check that lives in the API route.
REVOKE ALL ON FUNCTION public.bootstrap_first_admin(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bootstrap_first_admin(text, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_admin(text, text) TO service_role;

-- Refresh PostgREST schema cache so the new RPC is immediately visible.
NOTIFY pgrst, 'reload schema';
