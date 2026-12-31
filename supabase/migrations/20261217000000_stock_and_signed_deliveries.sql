-- ====================================================================
-- PASO 2 de 2: stock y entregas firmadas
--
-- Ejecutar después del PASO 1. Se puede ejecutar más de una vez.
-- Si algo falla, no cambia nada. Termina con "PASO 2 LISTO".
--
--   1. Ajustar el total de un ítem reparte bien entre sitios y queda anotado.
--   2. Una entrega descuenta stock cuando se firma.
--   3. Una entrega firmada no se puede cambiar ni borrar.
--   4. La constancia pública recalcula la huella y avisa si no coincide.
-- ====================================================================

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.caller_can(text)') IS NULL THEN
    RAISE EXCEPTION 'Primero hay que ejecutar el PASO 1. No se cambió nada.';
  END IF;
END;
$$;

-- ─── 1. Stock por ítem ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION private.default_location(p_company_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.locations WHERE company_id = p_company_id
  ORDER BY is_default DESC, (status = 'activo') DESC, created_at LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.locations (company_id, name, code, type, is_default, status)
    VALUES (p_company_id, 'Sede Central / Depósito Principal', 'DEP-01', 'central', true, 'activo')
    RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END;
$$;

-- Saca unidades empezando por el sitio principal. Devuelve cuántas pudo sacar.
CREATE OR REPLACE FUNCTION private.take_stock(
  p_company_id uuid, p_item_id uuid, p_quantity integer, p_movement text,
  p_user_id uuid, p_employee_id uuid, p_document text, p_notes text
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row record;
  v_left integer := p_quantity;
  v_take integer;
BEGIN
  FOR v_row IN
    SELECT s.id, s.location_id, s.quantity FROM public.location_stock s
    JOIN public.locations l ON l.id = s.location_id
    WHERE s.company_id = p_company_id AND s.item_id = p_item_id AND s.quantity > 0
    ORDER BY l.is_default DESC, s.quantity DESC, s.id
    FOR UPDATE OF s
  LOOP
    EXIT WHEN v_left <= 0;
    v_take := least(v_left, v_row.quantity);
    UPDATE public.location_stock SET quantity = quantity - v_take, updated_at = now() WHERE id = v_row.id;
    INSERT INTO public.movements_log (company_id, item_id, movement_type, quantity, from_location_id,
      responsible_user_id, employee_id, related_document_id, notes)
    VALUES (p_company_id, p_item_id, p_movement,
      CASE WHEN p_movement = 'ajuste_inventario' THEN -v_take ELSE v_take END,
      v_row.location_id, p_user_id, p_employee_id, p_document, p_notes);
    v_left := v_left - v_take;
  END LOOP;
  RETURN p_quantity - v_left;
END;
$$;
REVOKE ALL ON FUNCTION private.default_location(uuid),
  private.take_stock(uuid, uuid, integer, text, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- p_total fija el total de la empresa; p_delta suma o resta. Se usa uno de los dos.
CREATE OR REPLACE FUNCTION public.adjust_item_stock(
  p_item_id uuid, p_total integer DEFAULT NULL, p_delta integer DEFAULT NULL, p_reason text DEFAULT NULL
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_company uuid := public.caller_company_id();
  v_now integer;
  v_delta integer;
  v_location uuid;
  v_notes text := 'Ajuste manual de inventario: ' || COALESCE(p_reason, 'sin motivo');
BEGIN
  IF NOT public.caller_can('manage_inventario')
     OR NOT EXISTS (SELECT 1 FROM public.inventory_items WHERE id = p_item_id AND company_id = v_company) THEN
    RAISE EXCEPTION 'No tenés permiso para ajustar este stock' USING ERRCODE = '42501';
  END IF;
  IF (p_total IS NULL) = (p_delta IS NULL) OR p_total < 0 THEN
    RAISE EXCEPTION 'La cantidad no es válida';
  END IF;
  -- Dos ajustes del mismo ítem esperan su turno
  PERFORM 1 FROM public.inventory_items WHERE id = p_item_id FOR UPDATE;
  PERFORM 1 FROM public.location_stock WHERE item_id = p_item_id AND company_id = v_company ORDER BY id FOR UPDATE;
  SELECT COALESCE(sum(quantity), 0) INTO v_now FROM public.location_stock
  WHERE item_id = p_item_id AND company_id = v_company;
  v_delta := COALESCE(p_delta, p_total - v_now);
  IF v_now + v_delta < 0 THEN
    RAISE EXCEPTION 'Hay % unidades y querés sacar %', v_now, -v_delta;
  END IF;

  IF v_delta > 0 THEN
    v_location := private.default_location(v_company);
    INSERT INTO public.location_stock AS ls (company_id, location_id, item_id, quantity, updated_at)
    VALUES (v_company, v_location, p_item_id, v_delta, now())
    ON CONFLICT (location_id, item_id) DO UPDATE SET quantity = ls.quantity + EXCLUDED.quantity, updated_at = now();
    INSERT INTO public.movements_log (company_id, item_id, movement_type, quantity, to_location_id, responsible_user_id, notes)
    VALUES (v_company, p_item_id, 'ajuste_inventario', v_delta, v_location, auth.uid(), v_notes);
  ELSIF v_delta < 0 THEN
    PERFORM private.take_stock(v_company, p_item_id, -v_delta, 'ajuste_inventario', auth.uid(), NULL, NULL, v_notes);
  END IF;
  RETURN v_now + v_delta;
END;
$$;
REVOKE ALL ON FUNCTION public.adjust_item_stock(uuid, integer, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_item_stock(uuid, integer, integer, text) TO authenticated;

-- ─── 2. Datos nuevos de la firma ─────────────────────────────────────
ALTER TABLE public.epp_deliveries
  ADD COLUMN IF NOT EXISTS worker_observations text,
  ADD COLUMN IF NOT EXISTS accepted_statement text,
  ADD COLUMN IF NOT EXISTS evidence_snapshot jsonb;
COMMENT ON COLUMN public.epp_deliveries.worker_observations IS 'Lo que el trabajador dejó anotado al firmar';
COMMENT ON COLUMN public.epp_deliveries.accepted_statement IS 'Texto que se mostró y aceptó antes de firmar';
COMMENT ON COLUMN public.epp_deliveries.evidence_snapshot IS 'Datos del trabajador y del elemento al momento de firmar';

-- ─── 3. Huella ───────────────────────────────────────────────────────
-- v1: la que calcula la función sign-delivery. v2: la calcula la base y
-- suma observaciones, texto aceptado y datos del trabajador y del elemento.
CREATE OR REPLACE FUNCTION private.delivery_hash(d public.epp_deliveries, p_version text)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT encode(sha256(convert_to(CASE p_version
    WHEN 'v2' THEN jsonb_build_array(
      'ifsinrem-delivery-v2', d.id, d.company_id, d.employee_id, d.epp_item_id, d.quantity,
      to_char(d.delivery_date, 'YYYY-MM-DD'), d.supervisor_id,
      to_char(d.signed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
      d.ip_address, d.geolocation, d.device_info, d.signature_path, d.signature_sha256,
      d.notes, d.worker_observations, d.accepted_statement, d.evidence_snapshot)::text
    WHEN 'v1' THEN concat_ws('|', 'ifsinrem-signature-v1',
      'delivery_id=' || d.id, 'employee_id=' || d.employee_id, 'epp_item_id=' || d.epp_item_id,
      'quantity=' || d.quantity, 'delivery_date=' || to_char(d.delivery_date, 'YYYY-MM-DD'),
      'signed_at=' || to_char(d.signed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'ip=' || COALESCE(d.ip_address, ''), 'geo=' || COALESCE(d.geolocation, ''),
      'device=' || COALESCE(d.device_info, ''), 'signature_sha256=' || d.signature_sha256)
  END, 'UTF8')), 'hex')
$$;
REVOKE ALL ON FUNCTION private.delivery_hash(public.epp_deliveries, text) FROM PUBLIC, anon, authenticated;

-- ─── 4. Una entrega firmada no se toca ───────────────────────────────
-- Sin SECURITY DEFINER a propósito: current_user dice desde dónde se escribe.
-- El editor SQL y el borrado de una empresa por SuperAdmin no se frenan.
CREATE OR REPLACE FUNCTION public.guard_delivery()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_browser boolean := current_user IN ('anon', 'authenticated');
  v_api boolean := current_user IN ('anon', 'authenticated', 'service_role');
  v_seal text[] := ARRAY['status', 'signature_path', 'signed_at', 'ip_address', 'geolocation', 'device_info',
    'hash_sha256', 'signature_sha256', 'hash_algorithm', 'hash_payload_version', 'evidence_snapshot'];
  f text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF v_api AND OLD.status = 'firmado' THEN
      RAISE EXCEPTION 'Una entrega firmada no se puede borrar' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_browser AND (NEW.status <> 'pendiente' OR NEW.signature_path IS NOT NULL OR NEW.signed_at IS NOT NULL
                      OR NEW.hash_sha256 IS NOT NULL) THEN
      RAISE EXCEPTION 'Una entrega nueva empieza pendiente de firma' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF v_api AND OLD.status = 'firmado'
     AND (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    RAISE EXCEPTION 'Una entrega firmada no se puede modificar' USING ERRCODE = '42501';
  END IF;
  IF v_browser THEN
    FOREACH f IN ARRAY v_seal LOOP
      IF to_jsonb(NEW)->f IS DISTINCT FROM to_jsonb(OLD)->f THEN
        RAISE EXCEPTION 'La firma la registra el sistema' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS a_guard_delivery ON public.epp_deliveries;
CREATE TRIGGER a_guard_delivery BEFORE INSERT OR UPDATE OR DELETE ON public.epp_deliveries
  FOR EACH ROW EXECUTE FUNCTION public.guard_delivery();

CREATE OR REPLACE FUNCTION public.guard_employee_delete()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated', 'service_role')
     AND EXISTS (SELECT 1 FROM public.epp_deliveries WHERE employee_id = OLD.id AND status = 'firmado') THEN
    RAISE EXCEPTION 'Tiene entregas firmadas: dalo de baja en lugar de borrarlo' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS a_guard_employee_delete ON public.employees;
CREATE TRIGGER a_guard_employee_delete BEFORE DELETE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.guard_employee_delete();

-- Al firmar: guarda los datos del momento y calcula la huella
CREATE OR REPLACE FUNCTION public.seal_delivery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.signed_at := COALESCE(NEW.signed_at, now());
  SELECT jsonb_build_object(
    'employee_name', e.name, 'employee_dni', e.dni_cuil, 'employee_job', e.job_title,
    'item_name', i.name, 'item_brand', i.metadata->>'brand', 'item_model', i.metadata->>'type_model',
    'item_certified', i.metadata->>'certified', 'item_certification_body', i.metadata->>'certification_body',
    'item_certification_number', i.metadata->>'certification_number')
  INTO NEW.evidence_snapshot
  FROM public.employees e, public.inventory_items i
  WHERE e.id = NEW.employee_id AND i.id = NEW.epp_item_id;
  NEW.hash_algorithm := 'sha256';
  NEW.hash_payload_version := 'v2';
  NEW.hash_sha256 := private.delivery_hash(NEW, 'v2');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS b_seal_delivery ON public.epp_deliveries;
CREATE TRIGGER b_seal_delivery BEFORE UPDATE ON public.epp_deliveries
  FOR EACH ROW WHEN (NEW.status = 'firmado' AND OLD.status IS DISTINCT FROM 'firmado')
  EXECUTE FUNCTION public.seal_delivery();

-- Al firmar: descuenta stock. Si no alcanza, la firma vale igual y queda anotado.
CREATE OR REPLACE FUNCTION public.discount_signed_delivery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_taken integer;
BEGIN
  v_taken := private.take_stock(NEW.company_id, NEW.epp_item_id, NEW.quantity, 'entrega_epp',
    NEW.supervisor_id, NEW.employee_id, NEW.id::text, 'Entrega de EPP firmada');
  IF v_taken < NEW.quantity THEN
    INSERT INTO public.movements_log (company_id, item_id, movement_type, quantity, responsible_user_id,
      employee_id, related_document_id, notes)
    VALUES (NEW.company_id, NEW.epp_item_id, 'entrega_epp', 0, NEW.supervisor_id, NEW.employee_id, NEW.id::text,
      'Entrega firmada sin stock suficiente: faltó descontar ' || (NEW.quantity - v_taken));
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS c_discount_signed_delivery ON public.epp_deliveries;
CREATE TRIGGER c_discount_signed_delivery AFTER UPDATE ON public.epp_deliveries
  FOR EACH ROW WHEN (NEW.status = 'firmado' AND OLD.status IS DISTINCT FROM 'firmado')
  EXECUTE FUNCTION public.discount_signed_delivery();

-- ─── 5. Constancia pública ───────────────────────────────────────────
-- integrity: valida, alterada, no_comprobable o pendiente. Las firmas de
-- antes de este cambio se comprueban si se puede; si no, no se acusan.
-- La IP y la ubicación dejan de mostrarse a quien tenga el enlace.
CREATE OR REPLACE FUNCTION private.delivery_integrity(d public.epp_deliveries)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN d.status <> 'firmado' THEN 'pendiente'
    WHEN d.hash_payload_version = 'v2' THEN
      CASE WHEN d.hash_sha256 = private.delivery_hash(d, 'v2') THEN 'valida' ELSE 'alterada' END
    WHEN d.hash_payload_version = 'v1' AND d.hash_sha256 = private.delivery_hash(d, 'v1') THEN 'valida'
    ELSE 'no_comprobable' END
$$;
REVOKE ALL ON FUNCTION private.delivery_integrity(public.epp_deliveries) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_delivery_verification(p_delivery_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  d public.epp_deliveries%ROWTYPE;
  e public.employees%ROWTYPE;
  i public.inventory_items%ROWTYPE;
  c public.companies%ROWTYPE;
  s jsonb;
BEGIN
  SELECT * INTO d FROM public.epp_deliveries WHERE id = p_delivery_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO e FROM public.employees WHERE id = d.employee_id;
  SELECT * INTO i FROM public.inventory_items WHERE id = d.epp_item_id;
  SELECT * INTO c FROM public.companies WHERE id = d.company_id;
  s := COALESCE(d.evidence_snapshot, jsonb_build_object(
    'employee_name', e.name, 'employee_dni', e.dni_cuil, 'employee_job', e.job_title,
    'item_name', i.name, 'item_brand', i.metadata->>'brand', 'item_model', i.metadata->>'type_model',
    'item_certified', i.metadata->>'certified', 'item_certification_body', i.metadata->>'certification_body',
    'item_certification_number', i.metadata->>'certification_number'));

  RETURN jsonb_build_object('delivery', jsonb_build_object(
    'id', d.id,
    'quantity', d.quantity,
    'delivery_date', d.delivery_date,
    'status', d.status,
    'signed_at', d.signed_at,
    'hash_sha256', d.hash_sha256,
    'signature_sha256', d.signature_sha256,
    'signature_path', d.signature_path,
    'worker_observations', d.worker_observations,
    'integrity', private.delivery_integrity(d),
    'created_at', d.created_at,
    'employee', jsonb_build_object(
      'name', s->>'employee_name',
      'dni_cuil', CASE WHEN length(COALESCE(s->>'employee_dni', '')) > 4
                       THEN '***' || right(s->>'employee_dni', 4) ELSE '***' END,
      'job_title', s->>'employee_job'),
    'epp_item', jsonb_build_object(
      'name', s->>'item_name', 'category', i.category,
      'type_model', s->>'item_model', 'brand', s->>'item_brand',
      'certified', s->>'item_certified',
      'certification_body', s->>'item_certification_body',
      'certification_number', s->>'item_certification_number'),
    'company', jsonb_build_object('name', c.name, 'cuit', c.cuit)));
END;
$$;
REVOKE ALL ON FUNCTION public.get_public_delivery_verification(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_delivery_verification(uuid) TO anon, authenticated, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ─── Resultado: copiá esta tabla y pasámela ──────────────────────────
SELECT * FROM (VALUES
  (1, 'PASO 2 LISTO', 'stock y entregas firmadas'),
  (2, 'Entregas firmadas', (SELECT count(*)::text FROM public.epp_deliveries WHERE status = 'firmado')),
  (3, 'Con huella comprobada', (SELECT count(*)::text FROM public.epp_deliveries d
        WHERE status = 'firmado' AND private.delivery_integrity(d) = 'valida')),
  (4, 'Firmadas antes, sin poder comprobar', (SELECT count(*)::text FROM public.epp_deliveries d
        WHERE status = 'firmado' AND private.delivery_integrity(d) = 'no_comprobable')),
  (5, 'Pendientes de firma', (SELECT count(*)::text FROM public.epp_deliveries WHERE status <> 'firmado'))
) AS resultado(n, control, valor) ORDER BY n;
