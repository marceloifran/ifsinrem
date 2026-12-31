-- ====================================================================
-- PASO 1 de 2: acceso entre empresas, registro de cuentas y traslados
--
-- Se puede ejecutar más de una vez. Si algo falla, no cambia nada.
-- Al final muestra una tabla que empieza con "PASO 1 LISTO".
--
--   1. Reglas de acceso: cada persona ve y cambia solo su empresa.
--      Se reemplazan TODAS las reglas de las tablas principales, porque
--      la base publicada y el repositorio no coincidían.
--   2. Registro: solo con invitación. SuperAdmin crea empresas con clave.
--   3. Traslados: se repara el alta y se exige iniciar sesión.
-- ====================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;

-- ─── 1. Quién es y qué puede hacer la persona ────────────────────────
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS role_permissions jsonb;
COMMENT ON COLUMN public.companies.role_permissions IS
  'Permisos por rol que define la empresa. Vacío: valores por defecto.';

CREATE OR REPLACE FUNCTION public.caller_company_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.caller_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT role::text FROM public.user_roles WHERE user_id = auth.uid()
  ORDER BY array_position(ARRAY['owner','admin','responsable','operativo'], role::text)
  LIMIT 1
$$;

-- to_jsonb: la columna status se creó a mano y no está en el repositorio
CREATE OR REPLACE FUNCTION public.caller_company_frozen()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((SELECT to_jsonb(c)->>'status' = 'frozen' FROM public.companies c
                   WHERE c.id = public.caller_company_id()), false)
$$;

CREATE OR REPLACE FUNCTION public.caller_can(p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR public.caller_company_id() IS NULL THEN false
    WHEN public.caller_company_frozen() THEN false
    WHEN public.caller_role() IN ('owner', 'admin') THEN true
    -- Entregar y hacer firmar lo puede hacer cualquier usuario de la empresa, como hasta ahora
    WHEN p_permission = 'entregar_epp' THEN public.caller_role() IS NOT NULL
    ELSE COALESCE(
      (SELECT (c.role_permissions -> public.caller_role() ->> p_permission)::boolean
         FROM public.companies c WHERE c.id = public.caller_company_id()),
      public.caller_role() = 'responsable'
        AND p_permission IN ('manage_operarios', 'manage_inventario', 'manage_transfers'),
      false)
  END
$$;

CREATE OR REPLACE FUNCTION public.caller_is_company_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(public.caller_role() IN ('owner', 'admin'), false)
     AND NOT public.caller_company_frozen()
$$;

REVOKE ALL ON FUNCTION public.caller_company_id(), public.caller_role(),
  public.caller_company_frozen(), public.caller_can(text), public.caller_is_company_admin()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_company_id(), public.caller_role(),
  public.caller_company_frozen(), public.caller_can(text), public.caller_is_company_admin()
  TO authenticated, service_role;

-- Las cuentas sin rol pasaban por dueñas en la pantalla. Se les asigna uno:
-- la más antigua queda como dueña solo si la empresa no tiene administrador.
WITH sin_rol AS (
  SELECT p.id, p.company_id, row_number() OVER (PARTITION BY p.company_id ORDER BY p.created_at, p.id) AS n
  FROM public.profiles p
  WHERE p.company_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id)
)
INSERT INTO public.user_roles (user_id, role)
SELECT s.id, (CASE WHEN s.n = 1 AND NOT EXISTS (
    SELECT 1 FROM public.user_roles r JOIN public.profiles q ON q.id = r.user_id
    WHERE q.company_id = s.company_id AND r.role::text IN ('owner', 'admin')
  ) THEN 'owner' ELSE 'operativo' END)::public.app_role
FROM sin_rol s;

-- ─── 2. Reglas de acceso ─────────────────────────────────────────────
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'user_roles', 'companies', 'user_invitations', 'accountant_clients',
    'employees', 'epp_deliveries', 'epp_items', 'inventory_items', 'location_stock',
    'locations', 'movements_log', 'transfers', 'transfer_items', 'transfer_exceptions',
    'labor_documents', 'subscriptions'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
  END LOOP;
END;
$$;

-- (SELECT f()) hace que la base calcule el dato una vez por consulta y no por fila.
CREATE POLICY "Ver perfiles de mi empresa" ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR company_id = (SELECT public.caller_company_id()));
CREATE POLICY "Editar mi perfil" ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "Ver roles de mi empresa" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR user_id IN (
    SELECT id FROM public.profiles WHERE company_id = (SELECT public.caller_company_id())));

CREATE POLICY "Ver mi empresa" ON public.companies FOR SELECT TO authenticated
  USING (id = (SELECT public.caller_company_id()));
CREATE POLICY "Administradores editan su empresa" ON public.companies FOR UPDATE TO authenticated
  USING (id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can('manage_company_config')))
  WITH CHECK (id = (SELECT public.caller_company_id()));

CREATE POLICY "Administradores ven invitaciones" ON public.user_invitations FOR SELECT TO authenticated
  USING (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can('manage_users_roles')));
CREATE POLICY "Administradores cancelan invitaciones" ON public.user_invitations FOR DELETE TO authenticated
  USING (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can('manage_users_roles')));

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('employees',           'manage_operarios',  true),
    ('labor_documents',     'manage_operarios',  true),
    ('inventory_items',     'manage_inventario', true),
    ('location_stock',      'manage_inventario', true),
    ('locations',           'manage_locations',  true),
    ('transfers',           'manage_transfers',  false),
    ('transfer_exceptions', 'manage_transfers',  false)
  ) AS x(tabla, permiso, borra) LOOP
    IF to_regclass('public.' || r.tabla) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('CREATE POLICY "Ver datos de mi empresa" ON public.%I FOR SELECT TO authenticated
      USING (company_id = (SELECT public.caller_company_id()))', r.tabla);
    IF r.tabla <> 'transfers' THEN
      EXECUTE format('CREATE POLICY "Crear en mi empresa" ON public.%I FOR INSERT TO authenticated
        WITH CHECK (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can(%L)))', r.tabla, r.permiso);
      EXECUTE format('CREATE POLICY "Editar en mi empresa" ON public.%I FOR UPDATE TO authenticated
        USING (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can(%L)))
        WITH CHECK (company_id = (SELECT public.caller_company_id()))', r.tabla, r.permiso);
    END IF;
    IF r.borra THEN
      EXECUTE format('CREATE POLICY "Borrar en mi empresa" ON public.%I FOR DELETE TO authenticated
        USING (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can(%L)))', r.tabla, r.permiso);
    END IF;
  END LOOP;

  -- Catálogo viejo: solo lectura
  IF to_regclass('public.epp_items') IS NOT NULL THEN
    CREATE POLICY "Ver datos de mi empresa" ON public.epp_items FOR SELECT TO authenticated
      USING (company_id = (SELECT public.caller_company_id()));
  END IF;
  -- El plan no se cambia desde el navegador
  IF to_regclass('public.subscriptions') IS NOT NULL THEN
    CREATE POLICY "Ver mi suscripción" ON public.subscriptions FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()));
  END IF;
END;
$$;

CREATE POLICY "Ver datos de mi empresa" ON public.epp_deliveries FOR SELECT TO authenticated
  USING (company_id = (SELECT public.caller_company_id()));
CREATE POLICY "Registrar entregas de mi empresa" ON public.epp_deliveries FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.caller_company_id())
    AND (SELECT public.caller_can('entregar_epp'))
    AND employee_id IN (SELECT id FROM public.employees WHERE company_id = (SELECT public.caller_company_id()))
    AND epp_item_id IN (SELECT id FROM public.inventory_items WHERE company_id = (SELECT public.caller_company_id())));
CREATE POLICY "Editar entregas de mi empresa" ON public.epp_deliveries FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can('entregar_epp')))
  WITH CHECK (company_id = (SELECT public.caller_company_id())
    AND employee_id IN (SELECT id FROM public.employees WHERE company_id = (SELECT public.caller_company_id()))
    AND epp_item_id IN (SELECT id FROM public.inventory_items WHERE company_id = (SELECT public.caller_company_id())));
CREATE POLICY "Anular entregas de mi empresa" ON public.epp_deliveries FOR DELETE TO authenticated
  USING (company_id = (SELECT public.caller_company_id()) AND (SELECT public.caller_can('entregar_epp')));

-- Historial y contenido de traslados: se escriben solo desde las funciones
CREATE POLICY "Ver datos de mi empresa" ON public.movements_log FOR SELECT TO authenticated
  USING (company_id = (SELECT public.caller_company_id()));
CREATE POLICY "Ver contenido de traslados" ON public.transfer_items FOR SELECT TO authenticated
  USING (transfer_id IN (SELECT id FROM public.transfers WHERE company_id = (SELECT public.caller_company_id())));

-- Campos que nadie cambia desde el navegador: empresa, plan y límites.
-- Las funciones de la base y el editor SQL no pasan por este control.
CREATE OR REPLACE FUNCTION public.guard_profile_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_free text[] := ARRAY['name', 'phone', 'whatsapp_enabled', 'sector', 'updated_at',
                         'onboarding_completed', 'onboarding_step', 'suggested_templates_shown'];
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND (to_jsonb(NEW) - v_free) IS DISTINCT FROM (to_jsonb(OLD) - v_free) THEN
    RAISE EXCEPTION 'Ese dato del perfil no se puede cambiar' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS a_guard_profile_fields ON public.profiles;
CREATE TRIGGER a_guard_profile_fields BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_fields();

CREATE OR REPLACE FUNCTION public.guard_company_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  f text;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    FOREACH f IN ARRAY ARRAY['id', 'plan', 'status', 'created_at'] LOOP
      IF to_jsonb(NEW)->f IS DISTINCT FROM to_jsonb(OLD)->f THEN
        RAISE EXCEPTION 'El plan y el estado de la empresa los cambia ifsinrem' USING ERRCODE = '42501';
      END IF;
    END LOOP;
    IF NEW.role_permissions IS DISTINCT FROM OLD.role_permissions AND NOT public.caller_is_company_admin() THEN
      RAISE EXCEPTION 'Solo los administradores cambian los permisos' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS a_guard_company_fields ON public.companies;
CREATE TRIGGER a_guard_company_fields BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.guard_company_fields();

-- Archivos: logos de cada empresa y firmas solo mientras la entrega está pendiente
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'storage' AND tablename = 'objects'
             AND concat(qual, with_check) ~ '''(company-logos|signatures|obligation-files)''' LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
  END LOOP;
END;
$$;

CREATE POLICY "Ver logos" ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'company-logos');
CREATE POLICY "Subir logo de mi empresa" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'company-logos' AND (SELECT public.caller_can('manage_company_config'))
    AND split_part(name, '/', 1) = (SELECT public.caller_company_id())::text);
CREATE POLICY "Cambiar logo de mi empresa" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'company-logos' AND (SELECT public.caller_can('manage_company_config'))
    AND split_part(name, '/', 1) = (SELECT public.caller_company_id())::text);
CREATE POLICY "Borrar logo de mi empresa" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'company-logos' AND (SELECT public.caller_can('manage_company_config'))
    AND split_part(name, '/', 1) = (SELECT public.caller_company_id())::text);

-- Las firmas se guardan como "signatures/<id de la entrega>_sig.png"
CREATE OR REPLACE FUNCTION public.caller_signature_file(p_name text, p_pending_only boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_name !~ '^signatures/[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}_sig\.png$' THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.epp_deliveries d
    WHERE d.id = substring(p_name FROM 12 FOR 36)::uuid
      AND d.company_id = public.caller_company_id()
      AND (NOT p_pending_only OR (d.status <> 'firmado' AND public.caller_can('entregar_epp'))));
END;
$$;
REVOKE ALL ON FUNCTION public.caller_signature_file(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_signature_file(text, boolean) TO authenticated;

CREATE POLICY "Ver firmas de mi empresa" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'signatures' AND public.caller_signature_file(name, false));
CREATE POLICY "Subir firma pendiente" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'signatures' AND public.caller_signature_file(name, true));
CREATE POLICY "Reintentar firma pendiente" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'signatures' AND public.caller_signature_file(name, true))
  WITH CHECK (bucket_id = 'signatures' AND public.caller_signature_file(name, true));

-- ─── 3. Invitaciones y registro ──────────────────────────────────────
ALTER TABLE public.user_invitations
  ADD COLUMN IF NOT EXISTS role public.app_role NOT NULL DEFAULT 'operativo',
  ADD COLUMN IF NOT EXISTS token uuid NOT NULL DEFAULT gen_random_uuid(),
  ALTER COLUMN invited_by DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS user_invitations_token_key ON public.user_invitations (token);

UPDATE public.user_invitations i SET company_id = p.company_id
FROM public.profiles p WHERE i.company_id IS NULL AND p.id = i.invited_by;

CREATE OR REPLACE FUNCTION private.plan_max_users(p_plan text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_plan WHEN 'enterprise' THEN -1 WHEN 'professional' THEN 15 ELSE 3 END
$$;

CREATE OR REPLACE FUNCTION public.create_invitation(p_email text, p_role text DEFAULT 'operativo')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_company uuid := public.caller_company_id();
  v_email text := lower(trim(p_email));
  v_max integer;
  v_token uuid;
BEGIN
  IF NOT public.caller_can('manage_users_roles') THEN
    RAISE EXCEPTION 'Solo los administradores pueden invitar usuarios' USING ERRCODE = '42501';
  END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'El correo no es válido';
  END IF;
  IF p_role NOT IN ('admin', 'responsable', 'operativo')
     OR (p_role = 'admin' AND NOT public.caller_is_company_admin()) THEN
    RAISE EXCEPTION 'No podés invitar con ese rol' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'Ese correo ya tiene una cuenta';
  END IF;

  PERFORM 1 FROM public.companies WHERE id = v_company FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.user_invitations
             WHERE company_id = v_company AND lower(invited_email) = v_email AND status = 'pending') THEN
    RAISE EXCEPTION 'Ese correo ya tiene una invitación pendiente';
  END IF;
  SELECT private.plan_max_users(plan::text) INTO v_max FROM public.companies WHERE id = v_company;
  IF v_max <> -1 AND v_max <= (SELECT count(*) FROM public.profiles WHERE company_id = v_company)
       + (SELECT count(*) FROM public.user_invitations WHERE company_id = v_company AND status = 'pending') THEN
    RAISE EXCEPTION 'Tu plan permite hasta % usuarios, contando las invitaciones pendientes', v_max;
  END IF;

  INSERT INTO public.user_invitations (invited_by, invited_email, company_id, role, status)
  VALUES (auth.uid(), v_email, v_company, p_role::public.app_role, 'pending')
  RETURNING token INTO v_token;
  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_invitation(p_token uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('email', i.invited_email, 'company_name', c.name)
  FROM public.user_invitations i JOIN public.companies c ON c.id = i.company_id
  WHERE i.token = p_token AND i.status = 'pending'
$$;

CREATE OR REPLACE FUNCTION public.set_user_role(p_user_id uuid, p_role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_company uuid := public.caller_company_id();
  v_current text;
BEGIN
  IF NOT public.caller_can('manage_users_roles') THEN
    RAISE EXCEPTION 'Solo los administradores pueden cambiar roles' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.companies WHERE id = v_company FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id AND company_id = v_company) THEN
    RAISE EXCEPTION 'Esa persona no es de tu empresa' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('owner', 'admin', 'responsable', 'operativo') THEN
    RAISE EXCEPTION 'Rol desconocido';
  END IF;
  SELECT role::text INTO v_current FROM public.user_roles WHERE user_id = p_user_id
  ORDER BY array_position(ARRAY['owner','admin','responsable','operativo'], role::text) LIMIT 1;

  IF (p_role = 'owner' OR v_current = 'owner') AND public.caller_role() <> 'owner' THEN
    RAISE EXCEPTION 'Solo el dueño puede cambiar ese rol' USING ERRCODE = '42501';
  END IF;
  IF (p_role = 'admin' OR v_current = 'admin') AND NOT public.caller_is_company_admin() THEN
    RAISE EXCEPTION 'Solo un administrador puede cambiar ese rol' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('owner', 'admin') AND NOT EXISTS (
    SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id = r.user_id
    WHERE p.company_id = v_company AND r.role::text IN ('owner', 'admin') AND r.user_id <> p_user_id
  ) THEN
    RAISE EXCEPTION 'La empresa necesita al menos un administrador';
  END IF;

  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, p_role::public.app_role);
END;
$$;

REVOKE ALL ON FUNCTION public.create_invitation(text, text), public.set_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invitation(text, text), public.set_user_role(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.get_invitation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invitation(uuid) TO anon, authenticated;

-- Nadie crea una cuenta sin el enlace de una invitación pendiente.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_inv public.user_invitations%ROWTYPE;
  v_plan public.user_plan;
BEGIN
  SELECT * INTO v_inv FROM public.user_invitations
  WHERE token::text = NEW.raw_user_meta_data->>'invite_token'
    AND lower(invited_email) = lower(NEW.email)
    AND status = 'pending' AND company_id IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'signup requires a pending invitation' USING ERRCODE = '42501';
  END IF;

  SELECT plan INTO v_plan FROM public.companies WHERE id = v_inv.company_id;
  INSERT INTO public.profiles (id, email, name, phone, plan, company_id, max_users)
  VALUES (
    NEW.id, NEW.email,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'phone',
    v_plan, v_inv.company_id, private.plan_max_users(v_plan::text)
  );
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, v_inv.role);
  UPDATE public.user_invitations
  SET status = 'accepted', invited_user_id = NEW.id, accepted_at = now()
  WHERE id = v_inv.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- SuperAdmin: crea la empresa y la invitación de su dueño
CREATE OR REPLACE FUNCTION public.superadmin_create_company(
  p_key text, p_name text, p_plan text, p_admin_email text, p_cuit text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text := lower(trim(p_admin_email));
  v_company uuid;
  v_token uuid;
BEGIN
  PERFORM private.require_superadmin_key(p_key);
  IF COALESCE(trim(p_name), '') = '' THEN RAISE EXCEPTION 'Falta el nombre de la empresa'; END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'Ese correo ya tiene una cuenta';
  END IF;
  INSERT INTO public.companies (name, cuit, plan)
  VALUES (trim(p_name), NULLIF(trim(p_cuit), ''), p_plan::public.user_plan) RETURNING id INTO v_company;
  INSERT INTO public.locations (company_id, name, code, type, is_default, status)
  VALUES (v_company, 'Sede Central / Depósito Principal', 'DEP-01', 'central', true, 'activo');
  INSERT INTO public.user_invitations (invited_email, company_id, role, status)
  VALUES (v_email, v_company, 'owner', 'pending') RETURNING token INTO v_token;
  RETURN jsonb_build_object('company_id', v_company, 'invite_token', v_token);
END;
$$;
REVOKE ALL ON FUNCTION public.superadmin_create_company(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_create_company(text, text, text, text, text) TO anon, authenticated;

-- Las funciones originales del panel se crearon a mano. Se llaman desde otras que
-- no traen un esquema por defecto, así que cada una necesita el suyo.
DO $$
DECLARE
  v_fn regprocedure;
BEGIN
  FOR v_fn IN SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('get_superadmin_companies_overview', 'update_company_plan_and_limits',
                      'set_company_status', 'delete_company_cascade')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', v_fn);
  END LOOP;
END;
$$;

-- ─── 4. Traslados ────────────────────────────────────────────────────
-- Saca del origen todo lo que figura en el traslado y lo deja en tránsito.
CREATE OR REPLACE FUNCTION private.ship_transfer(p_transfer_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_transfer public.transfers%ROWTYPE;
  v_item record;
  v_left integer;
BEGIN
  SELECT * INTO v_transfer FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  FOR v_item IN
    SELECT ti.item_id, ti.dispatched_qty AS qty, i.name
    FROM public.transfer_items ti JOIN public.inventory_items i ON i.id = ti.item_id
    WHERE ti.transfer_id = p_transfer_id ORDER BY ti.item_id
  LOOP
    UPDATE public.location_stock SET quantity = quantity - v_item.qty, updated_at = now()
    WHERE location_id = v_transfer.origin_location_id AND item_id = v_item.item_id AND quantity >= v_item.qty;
    IF NOT FOUND THEN
      SELECT quantity INTO v_left FROM public.location_stock
      WHERE location_id = v_transfer.origin_location_id AND item_id = v_item.item_id;
      RAISE EXCEPTION 'No alcanza el stock de "%" en el origen: hay % y querés despachar %',
        v_item.name, COALESCE(v_left, 0), v_item.qty;
    END IF;
    INSERT INTO public.movements_log (company_id, item_id, movement_type, quantity, from_location_id,
      to_location_id, responsible_user_id, related_document_id, notes)
    VALUES (v_transfer.company_id, v_item.item_id, 'transferencia_despacho', v_item.qty,
      v_transfer.origin_location_id, v_transfer.destination_location_id, auth.uid(),
      v_transfer.tracking_code, 'Despacho de transferencia ' || v_transfer.tracking_code);
  END LOOP;
  UPDATE public.transfers
  SET status = 'en_transito', dispatched_at = now(), sender_user_id = auth.uid(), updated_at = now()
  WHERE id = p_transfer_id;
END;
$$;
REVOKE ALL ON FUNCTION private.ship_transfer(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.dispatch_transfer(
  p_company_id uuid,
  p_origin_location_id uuid,
  p_destination_location_id uuid,
  p_tracking_code text,
  p_items jsonb,
  p_transport_carrier text DEFAULT NULL,
  p_transport_vehicle_plate text DEFAULT NULL,
  p_transport_driver_name text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_remito_number text DEFAULT NULL,
  p_dispatch_immediately boolean DEFAULT true,
  p_sender_user_id uuid DEFAULT NULL,
  p_qr_token text DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_transfer_id uuid;
  v_wanted integer;
BEGIN
  IF p_company_id IS DISTINCT FROM public.caller_company_id() OR NOT public.caller_can('manage_transfers') THEN
    RAISE EXCEPTION 'No tenés permiso para despachar traslados' USING ERRCODE = '42501';
  END IF;
  IF p_origin_location_id = p_destination_location_id THEN
    RAISE EXCEPTION 'El origen y el destino tienen que ser distintos';
  END IF;
  IF (SELECT count(*) FROM public.locations
      WHERE company_id = p_company_id AND id IN (p_origin_location_id, p_destination_location_id)) <> 2 THEN
    RAISE EXCEPTION 'El origen o el destino no son de tu empresa' USING ERRCODE = '42501';
  END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Agregá al menos un ítem';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_items) AS x(item_id uuid, quantity integer)
             WHERE COALESCE(x.quantity, 0) <= 0) THEN
    RAISE EXCEPTION 'Las cantidades tienen que ser mayores a cero';
  END IF;
  SELECT count(DISTINCT x.item_id) INTO v_wanted FROM jsonb_to_recordset(p_items) AS x(item_id uuid);
  IF v_wanted <> (SELECT count(*) FROM public.inventory_items WHERE company_id = p_company_id
                  AND id IN (SELECT x.item_id FROM jsonb_to_recordset(p_items) AS x(item_id uuid))) THEN
    RAISE EXCEPTION 'Hay ítems que no son de tu empresa' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.transfers (company_id, tracking_code, origin_location_id, destination_location_id,
    status, sender_user_id, transport_carrier, transport_vehicle_plate, transport_driver_name,
    notes, remito_number, qr_token)
  VALUES (p_company_id, p_tracking_code, p_origin_location_id, p_destination_location_id,
    'borrador', auth.uid(), p_transport_carrier, p_transport_vehicle_plate, p_transport_driver_name,
    p_notes, p_remito_number,
    -- Dos UUID al azar: no depende de pgcrypto, que era lo que fallaba
    COALESCE(p_qr_token, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
  RETURNING id INTO v_transfer_id;

  -- El mismo ítem en dos renglones queda en uno solo
  INSERT INTO public.transfer_items (transfer_id, item_id, requested_qty, dispatched_qty, status)
  SELECT v_transfer_id, x.item_id, sum(x.quantity), sum(x.quantity), 'pendiente'
  FROM jsonb_to_recordset(p_items) AS x(item_id uuid, quantity integer) GROUP BY x.item_id;

  IF p_dispatch_immediately THEN
    PERFORM private.ship_transfer(v_transfer_id);
  END IF;
  RETURN v_transfer_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_draft_transfer(p_transfer_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM public.transfers
  WHERE id = p_transfer_id AND company_id = public.caller_company_id() FOR UPDATE;
  IF v_status IS NULL OR NOT public.caller_can('manage_transfers') THEN
    RAISE EXCEPTION 'No tenés permiso para despachar este traslado' USING ERRCODE = '42501';
  END IF;
  IF v_status NOT IN ('borrador', 'preparada') THEN
    RAISE EXCEPTION 'Este traslado ya no es un borrador';
  END IF;
  PERFORM private.ship_transfer(p_transfer_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.receive_transfer(
  p_transfer_id uuid,
  p_received_items jsonb,
  p_exceptions jsonb DEFAULT '[]'::jsonb,
  p_receiver_user_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_transfer public.transfers%ROWTYPE;
  v_exceptions jsonb := COALESCE(p_exceptions, '[]'::jsonb);
  v_item record;
  v_differs boolean := jsonb_array_length(COALESCE(p_exceptions, '[]'::jsonb)) > 0;
  v_item_status text;
  v_status text;
BEGIN
  SELECT * INTO v_transfer FROM public.transfers
  WHERE id = p_transfer_id AND company_id = public.caller_company_id() FOR UPDATE;
  IF NOT FOUND OR NOT public.caller_can('manage_transfers') THEN
    RAISE EXCEPTION 'No tenés permiso para recibir este traslado' USING ERRCODE = '42501';
  END IF;
  IF v_transfer.status IN ('recibida', 'recibida_con_diferencias') THEN
    RETURN jsonb_build_object('success', true, 'status', v_transfer.status,
      'has_exceptions', v_transfer.status = 'recibida_con_diferencias', 'already_received', true);
  END IF;
  IF v_transfer.status NOT IN ('despachada', 'en_transito') THEN
    RAISE EXCEPTION 'Este traslado todavía no salió del origen';
  END IF;

  -- Lo despachado sale de la base, no de lo que mande el teléfono
  FOR v_item IN
    SELECT ti.id, ti.item_id, ti.dispatched_qty, x.received_qty, x.difference_notes, x.n,
           EXISTS (SELECT 1 FROM jsonb_to_recordset(v_exceptions) AS e(item_id uuid, exception_type text)
                   WHERE e.item_id = ti.item_id AND e.exception_type = 'dano') AS damaged
    FROM public.transfer_items ti
    LEFT JOIN (SELECT r.item_id, max(r.received_qty) AS received_qty, max(r.difference_notes) AS difference_notes, count(*) AS n
               FROM jsonb_to_recordset(p_received_items) AS r(item_id uuid, received_qty integer, difference_notes text)
               GROUP BY r.item_id) x ON x.item_id = ti.item_id
    WHERE ti.transfer_id = p_transfer_id ORDER BY ti.item_id
  LOOP
    IF v_item.received_qty IS NULL OR v_item.received_qty < 0 OR v_item.n <> 1 THEN
      RAISE EXCEPTION 'Falta contar un ítem del traslado';
    END IF;
    v_item_status := CASE
      WHEN v_item.damaged THEN 'danado'
      WHEN v_item.received_qty = v_item.dispatched_qty THEN 'ok'
      WHEN v_item.received_qty < v_item.dispatched_qty THEN 'faltante'
      ELSE 'sobrante' END;
    v_differs := v_differs OR v_item_status <> 'ok';
    UPDATE public.transfer_items
    SET received_qty = v_item.received_qty, status = v_item_status, difference_notes = v_item.difference_notes
    WHERE id = v_item.id;
    IF v_item.received_qty > 0 THEN
      INSERT INTO public.location_stock AS ls (company_id, location_id, item_id, quantity, updated_at)
      VALUES (v_transfer.company_id, v_transfer.destination_location_id, v_item.item_id, v_item.received_qty, now())
      ON CONFLICT (location_id, item_id) DO UPDATE
        SET quantity = ls.quantity + EXCLUDED.quantity, updated_at = now();
      INSERT INTO public.movements_log (company_id, item_id, movement_type, quantity, from_location_id,
        to_location_id, responsible_user_id, related_document_id, notes)
      VALUES (v_transfer.company_id, v_item.item_id, 'transferencia_recepcion', v_item.received_qty,
        v_transfer.origin_location_id, v_transfer.destination_location_id, auth.uid(), v_transfer.tracking_code,
        'Recepción física de transferencia ' || v_transfer.tracking_code || ' (' || v_item_status || ')');
    END IF;
  END LOOP;

  INSERT INTO public.transfer_exceptions (company_id, transfer_id, item_id, exception_type, declared_qty,
    actual_qty, difference, photo_evidence_url, notes, reported_by, resolved, created_at)
  SELECT v_transfer.company_id, p_transfer_id, e.item_id, e.exception_type, ti.dispatched_qty,
    COALESCE(e.actual_qty, 0), COALESCE(e.actual_qty, 0) - ti.dispatched_qty, e.photo_evidence_url, e.notes,
    auth.uid(), false, now()
  FROM jsonb_to_recordset(v_exceptions) AS e(item_id uuid, exception_type text, actual_qty integer,
    photo_evidence_url text, notes text)
  JOIN public.transfer_items ti ON ti.transfer_id = p_transfer_id AND ti.item_id = e.item_id;

  v_status := CASE WHEN v_differs THEN 'recibida_con_diferencias' ELSE 'recibida' END;
  UPDATE public.transfers
  SET status = v_status, receiver_user_id = auth.uid(), received_at = now(), updated_at = now()
  WHERE id = p_transfer_id;
  RETURN jsonb_build_object('success', true, 'status', v_status, 'has_exceptions', v_differs, 'already_received', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.adjust_location_stock(
  p_company_id uuid,
  p_location_id uuid,
  p_item_id uuid,
  p_new_quantity integer,
  p_reason text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_prev integer;
BEGIN
  IF p_company_id IS DISTINCT FROM public.caller_company_id() OR NOT public.caller_can('manage_inventario')
     OR NOT EXISTS (SELECT 1 FROM public.locations WHERE id = p_location_id AND company_id = p_company_id)
     OR NOT EXISTS (SELECT 1 FROM public.inventory_items WHERE id = p_item_id AND company_id = p_company_id) THEN
    RAISE EXCEPTION 'No tenés permiso para ajustar este stock' USING ERRCODE = '42501';
  END IF;
  IF p_new_quantity IS NULL OR p_new_quantity < 0 THEN
    RAISE EXCEPTION 'La cantidad no puede ser negativa';
  END IF;
  INSERT INTO public.location_stock (company_id, location_id, item_id, quantity)
  VALUES (p_company_id, p_location_id, p_item_id, 0) ON CONFLICT (location_id, item_id) DO NOTHING;
  SELECT quantity INTO v_prev FROM public.location_stock
  WHERE location_id = p_location_id AND item_id = p_item_id FOR UPDATE;
  UPDATE public.location_stock SET quantity = p_new_quantity, updated_at = now()
  WHERE location_id = p_location_id AND item_id = p_item_id;
  INSERT INTO public.movements_log (company_id, item_id, movement_type, quantity, to_location_id, responsible_user_id, notes)
  VALUES (p_company_id, p_item_id, 'ajuste_inventario', p_new_quantity - v_prev, p_location_id, auth.uid(),
    'Ajuste manual de inventario: ' || COALESCE(p_reason, 'sin motivo') || ' (de ' || v_prev || ' a ' || p_new_quantity || ')');
  RETURN jsonb_build_object('success', true, 'previous_quantity', v_prev, 'new_quantity', p_new_quantity);
END;
$$;

DO $$
DECLARE
  v_fn regprocedure;
BEGIN
  -- Supabase le da permiso a los visitantes por defecto: hay que quitarlo por nombre
  FOR v_fn IN SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('dispatch_transfer', 'dispatch_draft_transfer', 'receive_transfer', 'adjust_location_stock')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn);
  END LOOP;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ─── Resultado: copiá esta tabla y pasámela ──────────────────────────
SELECT * FROM (VALUES
  (1, 'PASO 1 LISTO', 'accesos, registro y traslados'),
  (2, 'Un visitante puede despachar', CASE WHEN EXISTS (
        SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'dispatch_transfer'
        AND has_function_privilege('anon', oid, 'EXECUTE')) THEN 'SÍ, avisame' ELSE 'no' END),
  (3, 'Funciones de despacho', (SELECT count(*)::text FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace AND proname = 'dispatch_transfer')),
  (4, 'Otros disparadores al crear cuentas', COALESCE((SELECT string_agg(tgname, ', ') FROM pg_trigger
        WHERE tgrelid = 'auth.users'::regclass AND NOT tgisinternal AND tgname <> 'on_auth_user_created'), 'ninguno')),
  (5, 'Reglas de archivos sin carpeta definida', COALESCE((SELECT string_agg(policyname, ', ') FROM pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects' AND concat(qual, with_check) !~ 'bucket_id'), 'ninguna')),
  (6, 'Cuentas sin empresa', (SELECT count(*)::text FROM public.profiles WHERE company_id IS NULL)),
  (7, 'Empresas sin administrador', (SELECT count(*)::text FROM public.companies c WHERE NOT EXISTS (
        SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
        WHERE p.company_id = c.id AND r.role::text IN ('owner', 'admin'))))
) AS resultado(n, control, valor) ORDER BY n;
