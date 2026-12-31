-- ====================================================================
-- MIGRATION: SuperAdmin key checked in the database
--
-- Moves the SuperAdmin key check from the browser to the database.
--
--   1. Stores only the SHA-256 of a random key, in a schema the API does
--      not expose.
--   2. Adds superadmin_* functions that require the key on every call.
--   3. Stops browsers from calling the original functions directly. Their
--      bodies are not touched: the new functions call them.
--
-- To issue the first key, or a new one (the old one stops working):
--   SELECT private.rotate_superadmin_key();
-- It is shown once. Run it from the Supabase SQL Editor.
-- ====================================================================

BEGIN;

-- ─── 1. Check that the original functions are the ones we expect ─────
-- They were created by hand and are not in this repository.
DO $$
DECLARE
  v_name text;
  v_count integer;
BEGIN
  FOREACH v_name IN ARRAY ARRAY[
    'get_superadmin_companies_overview',
    'update_company_plan_and_limits',
    'set_company_status',
    'delete_company_cascade'
  ] LOOP
    SELECT count(*) INTO v_count
    FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname = v_name;
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'Nothing was changed: expected one function public.%, found %', v_name, v_count;
    END IF;
  END LOOP;

  IF NOT (SELECT proretset FROM pg_proc
          WHERE pronamespace = 'public'::regnamespace
            AND proname = 'get_superadmin_companies_overview') THEN
    RAISE EXCEPTION 'Nothing was changed: get_superadmin_companies_overview does not return rows';
  END IF;
END;
$$;

-- ─── 2. Key storage ──────────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.superadmin_key (
  id         boolean     PRIMARY KEY DEFAULT true CHECK (id),
  key_hash   bytea       NOT NULL,
  rotated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.superadmin_key ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.superadmin_key FROM PUBLIC, anon, authenticated;

-- The key is random (122 bits), so a plain SHA-256 is enough and guessing
-- it is not practical.
CREATE OR REPLACE FUNCTION private.rotate_superadmin_key()
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_key text := 'ifs-' || replace(gen_random_uuid()::text, '-', '');
BEGIN
  INSERT INTO private.superadmin_key (id, key_hash, rotated_at)
  VALUES (true, sha256(convert_to(v_key, 'UTF8')), now())
  ON CONFLICT (id) DO UPDATE
    SET key_hash = EXCLUDED.key_hash, rotated_at = EXCLUDED.rotated_at;
  RETURN v_key;
END;
$$;
REVOKE ALL ON FUNCTION private.rotate_superadmin_key() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.require_superadmin_key(p_key text)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.superadmin_key
    WHERE key_hash = sha256(convert_to(p_key, 'UTF8'))
  ) THEN
    RAISE EXCEPTION 'invalid superadmin key' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION private.require_superadmin_key(text) FROM PUBLIC, anon, authenticated;

-- ─── 3. Functions the panel calls ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.superadmin_companies_overview(p_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  RETURN (
    SELECT coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb)
    FROM public.get_superadmin_companies_overview() c
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_update_plan(
  p_key text, p_company_id uuid, p_plan text, p_max_users integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  -- Untyped literals, as the API sends them: p_plan may be text or an enum.
  EXECUTE format(
    'SELECT public.update_company_plan_and_limits(p_company_id => %L, p_plan => %L, p_max_users => %L)',
    p_company_id, p_plan, p_max_users
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_set_status(
  p_key text, p_company_id uuid, p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  EXECUTE format(
    'SELECT public.set_company_status(p_company_id => %L, p_status => %L)',
    p_company_id, p_status
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_delete_company(p_key text, p_company_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  EXECUTE format('SELECT public.delete_company_cascade(p_company_id => %L)', p_company_id);
END;
$$;

GRANT EXECUTE ON FUNCTION
  public.superadmin_companies_overview(text),
  public.superadmin_update_plan(text, uuid, text, integer),
  public.superadmin_set_status(text, uuid, text),
  public.superadmin_delete_company(text, uuid)
TO anon, authenticated;

-- ─── 4. Close direct access to the original functions ────────────────
DO $$
DECLARE
  v_fn regprocedure;
BEGIN
  FOR v_fn IN
    SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('get_superadmin_companies_overview', 'update_company_plan_and_limits',
                      'set_company_status', 'delete_company_cascade')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
  END LOOP;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
