-- ====================================================================
-- Alta de empresas por invitación
--
-- Se puede ejecutar más de una vez. Si algo falla, no cambia nada.
-- No borra empresas, cuentas ni datos. Al final muestra "LISTO".
--
--   1. El panel lista todas las empresas, también las que todavía no
--      tienen usuarios, con la invitación pendiente de su administrador.
--   2. SuperAdmin puede corregir el correo de esa invitación o invitar a
--      un administrador a una empresa que se quedó sin ninguno.
--   3. Se valida el correo antes de crear la empresa.
-- ====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.superadmin_companies_overview(p_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'cuit', c.cuit, 'plan', c.plan,
      'max_users', private.plan_max_users(c.plan::text),
      'user_count', (SELECT count(*) FROM public.profiles p WHERE p.company_id = c.id),
      -- to_jsonb: la columna status se creó a mano y no está en el repositorio
      'status', COALESCE(to_jsonb(c)->>'status', 'active'),
      'created_at', c.created_at,
      'has_admin', EXISTS (
        SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
        WHERE p.company_id = c.id AND r.role::text IN ('owner', 'admin')),
      'pending_admin', (
        SELECT jsonb_build_object('email', i.invited_email, 'token', i.token)
        FROM public.user_invitations i
        WHERE i.company_id = c.id AND i.status = 'pending' AND i.role::text IN ('owner', 'admin')
        ORDER BY (i.role::text = 'owner') DESC, i.created_at DESC LIMIT 1)
    ) ORDER BY c.created_at DESC), '[]'::jsonb)
    FROM public.companies c
  );
END;
$$;

CREATE OR REPLACE FUNCTION private.check_invited_email(p_email text)
RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_email text := lower(trim(p_email));
BEGIN
  IF v_email IS NULL OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'El correo no es válido';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'Ese correo ya tiene una cuenta';
  END IF;
  RETURN v_email;
END;
$$;
REVOKE ALL ON FUNCTION private.check_invited_email(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.superadmin_create_company(
  p_key text, p_name text, p_plan text, p_admin_email text, p_cuit text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text;
  v_company uuid;
  v_token uuid;
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  IF COALESCE(trim(p_name), '') = '' THEN RAISE EXCEPTION 'Falta el nombre de la empresa'; END IF;
  v_email := private.check_invited_email(p_admin_email);
  INSERT INTO public.companies (name, cuit, plan)
  VALUES (trim(p_name), NULLIF(trim(p_cuit), ''), p_plan::public.user_plan) RETURNING id INTO v_company;
  INSERT INTO public.locations (company_id, name, code, type, is_default, status)
  VALUES (v_company, 'Sede Central / Depósito Principal', 'DEP-01', 'central', true, 'activo');
  INSERT INTO public.user_invitations (invited_email, company_id, role, status)
  VALUES (v_email, v_company, 'owner', 'pending') RETURNING token INTO v_token;
  RETURN jsonb_build_object('company_id', v_company, 'invite_token', v_token);
END;
$$;

-- Para una empresa sin administrador. La invitación anterior deja de servir.
CREATE OR REPLACE FUNCTION public.superadmin_invite_admin(p_key text, p_company_id uuid, p_email text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text;
  v_token uuid;
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  PERFORM 1 FROM public.companies WHERE id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esa empresa no existe'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
             WHERE p.company_id = p_company_id AND r.role::text IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'La empresa ya tiene un administrador, que puede invitar a los demás';
  END IF;
  v_email := private.check_invited_email(p_email);
  DELETE FROM public.user_invitations
  WHERE company_id = p_company_id AND status = 'pending'
    AND (role::text IN ('owner', 'admin') OR lower(invited_email) = v_email);
  INSERT INTO public.user_invitations (invited_email, company_id, role, status)
  VALUES (v_email, p_company_id, 'owner', 'pending') RETURNING token INTO v_token;
  RETURN v_token;
END;
$$;

-- Las llama el panel con la clave de SuperAdmin, que se comprueba adentro
REVOKE ALL ON FUNCTION public.superadmin_invite_admin(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_invite_admin(text, uuid, text) TO anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

SELECT 'LISTO' AS resultado, count(*) AS empresas,
  count(*) FILTER (WHERE NOT EXISTS (
    SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.company_id = c.id AND r.role::text IN ('owner', 'admin'))) AS empresas_sin_administrador
FROM public.companies c;
