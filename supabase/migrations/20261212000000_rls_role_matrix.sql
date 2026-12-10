-- ====================================================================
-- MIGRATION: Fine-grained role matrix (SEC-04)
-- Aligns database-level authorization with the product permission matrix
-- (src/services/permissionService.ts):
--
--   owner / admin  : full access (UI grants them everything)
--   responsable    : manage operarios, inventario, transfers, deliveries
--   operativo      : read-only on operational data
--
-- What this migration does:
--   1. Adds caller_has_role() helper (SECURITY DEFINER, no RLS recursion)
--   2. Re-gates INSERT/UPDATE/DELETE policies on operational tables by role
--      (SELECT stays open to every company member, matching view_* perms)
--   3. Adds role checks inside dispatch_transfer / receive_transfer /
--      adjust_location_stock (SECURITY DEFINER bypasses RLS)
--   4. Lets admins update company info (UI already allows it; policy was
--      owner-only) and fixes user_roles management to include owners
--   5. Makes deprecated epp_items read-only
-- ====================================================================

-- ─── 1. Role helper ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.caller_has_role(_roles app_role[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = ANY(_roles)
  )
$$;

REVOKE ALL ON FUNCTION public.caller_has_role(app_role[]) FROM public;
GRANT EXECUTE ON FUNCTION public.caller_has_role(app_role[]) TO authenticated;

-- Role sets matching the UI permission matrix
--   manage_locations / manage_company_config / manage_users_roles -> owner+admin
--   manage_operarios / manage_inventario / manage_transfers           -> + responsable
--   operativo                                                       -> read-only

-- ─── 2. Re-gate write policies ───────────────────────────────────────

-- locations: only owner/admin manage locations
DROP POLICY IF EXISTS "Users can insert company locations" ON public.locations;
DROP POLICY IF EXISTS "Users can update company locations" ON public.locations;
DROP POLICY IF EXISTS "Users can delete company locations" ON public.locations;

CREATE POLICY "Admins can insert company locations" ON public.locations FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin']::app_role[]));

CREATE POLICY "Admins can update company locations" ON public.locations FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin']::app_role[]));

CREATE POLICY "Admins can delete company locations" ON public.locations FOR DELETE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin']::app_role[]));

-- inventory_items: owner/admin/responsable manage catalog
DROP POLICY IF EXISTS "Users can insert company inventory items" ON public.inventory_items;
DROP POLICY IF EXISTS "Users can update company inventory items" ON public.inventory_items;
DROP POLICY IF EXISTS "Users can delete company inventory items" ON public.inventory_items;

CREATE POLICY "Managers can insert company inventory items" ON public.inventory_items FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update company inventory items" ON public.inventory_items FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can delete company inventory items" ON public.inventory_items FOR DELETE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- location_stock: same manager set (RPCs handle atomic ops as definer)
DROP POLICY IF EXISTS "Users can insert company location stock" ON public.location_stock;
DROP POLICY IF EXISTS "Users can update company location stock" ON public.location_stock;
DROP POLICY IF EXISTS "Users can delete company location stock" ON public.location_stock;

CREATE POLICY "Managers can insert company location stock" ON public.location_stock FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update company location stock" ON public.location_stock FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can delete company location stock" ON public.location_stock FOR DELETE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- transfers
DROP POLICY IF EXISTS "Users can insert company transfers" ON public.transfers;
DROP POLICY IF EXISTS "Users can update company transfers" ON public.transfers;

CREATE POLICY "Managers can insert company transfers" ON public.transfers FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update company transfers" ON public.transfers FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- transfer_items
DROP POLICY IF EXISTS "Users can insert transfer items" ON public.transfer_items;
DROP POLICY IF EXISTS "Users can update transfer items" ON public.transfer_items;

CREATE POLICY "Managers can insert transfer items" ON public.transfer_items FOR INSERT TO authenticated
  WITH CHECK (transfer_id IN (SELECT id FROM public.transfers WHERE company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update transfer items" ON public.transfer_items FOR UPDATE TO authenticated
  USING (transfer_id IN (SELECT id FROM public.transfers WHERE company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- transfer_exceptions
DROP POLICY IF EXISTS "Users can insert transfer exceptions" ON public.transfer_exceptions;
DROP POLICY IF EXISTS "Users can update transfer exceptions" ON public.transfer_exceptions;

CREATE POLICY "Managers can insert transfer exceptions" ON public.transfer_exceptions FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update transfer exceptions" ON public.transfer_exceptions FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- movements_log: append-only audit trail; inserts restricted to managers
DROP POLICY IF EXISTS "Users can insert company movements log" ON public.movements_log;

CREATE POLICY "Managers can insert company movements log" ON public.movements_log FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- employees (operarios)
DROP POLICY IF EXISTS "Users can insert company employees" ON public.employees;
DROP POLICY IF EXISTS "Users can update company employees" ON public.employees;
DROP POLICY IF EXISTS "Users can delete company employees" ON public.employees;

CREATE POLICY "Managers can insert company employees" ON public.employees FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update company employees" ON public.employees FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can delete company employees" ON public.employees FOR DELETE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- epp_deliveries
DROP POLICY IF EXISTS "Users can insert company EPP deliveries" ON public.epp_deliveries;
DROP POLICY IF EXISTS "Users can update company EPP deliveries" ON public.epp_deliveries;
DROP POLICY IF EXISTS "Users can delete company EPP deliveries" ON public.epp_deliveries;

CREATE POLICY "Managers can insert company EPP deliveries" ON public.epp_deliveries FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update company EPP deliveries" ON public.epp_deliveries FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can delete company EPP deliveries" ON public.epp_deliveries FOR DELETE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- labor_documents
DROP POLICY IF EXISTS "Users can insert company labor documents" ON public.labor_documents;
DROP POLICY IF EXISTS "Users can update company labor documents" ON public.labor_documents;
DROP POLICY IF EXISTS "Users can delete company labor documents" ON public.labor_documents;

CREATE POLICY "Managers can insert company labor documents" ON public.labor_documents FOR INSERT TO authenticated
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
              AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can update company labor documents" ON public.labor_documents FOR UPDATE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

CREATE POLICY "Managers can delete company labor documents" ON public.labor_documents FOR DELETE TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
         AND public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]));

-- epp_items is deprecated: read-only from now on
DROP POLICY IF EXISTS "Users can insert company EPP items" ON public.epp_items;
DROP POLICY IF EXISTS "Users can update company EPP items" ON public.epp_items;
DROP POLICY IF EXISTS "Users can delete company EPP items" ON public.epp_items;

-- ─── 3. companies: admins can also update (UI already allows it) ─────
DROP POLICY IF EXISTS "Owners can update company info" ON public.companies;

CREATE POLICY "Owners and Admins can update company info"
  ON public.companies FOR UPDATE
  TO authenticated
  USING (
    id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND public.caller_has_role(ARRAY['owner','admin']::app_role[])
  );

-- ─── 4. user_roles: owners can manage roles too ──────────────────────
-- is_admin() only matches 'admin'; owners were silently blocked from
-- role management at the DB level.
DROP POLICY IF EXISTS "Only admins can manage roles" ON public.user_roles;

CREATE POLICY "Owners and admins can manage roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.caller_has_role(ARRAY['owner','admin']::app_role[]));

-- ─── 5. Role enforcement inside SECURITY DEFINER RPCs ────────────────
-- RLS does not apply inside these functions, so the role check must be
-- explicit. Manager set = owner/admin/responsable (matches manage_* perms).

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
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_caller_company uuid;
  v_transfer_id uuid;
  v_status text;
  v_dispatched_at timestamptz;
  v_item record;
  v_stock_qty integer;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT company_id INTO v_caller_company FROM public.profiles WHERE id = v_uid;
    IF v_caller_company IS DISTINCT FROM p_company_id THEN
      RAISE EXCEPTION 'forbidden: caller does not belong to company' USING ERRCODE = '42501';
    END IF;
    IF NOT public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]) THEN
      RAISE EXCEPTION 'forbidden: role cannot dispatch transfers' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_origin_location_id = p_destination_location_id THEN
    RAISE EXCEPTION 'origin and destination must differ';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'at least one item is required';
  END IF;

  v_status := CASE WHEN p_dispatch_immediately THEN 'en_transito' ELSE 'borrador' END;
  v_dispatched_at := CASE WHEN p_dispatch_immediately THEN now() ELSE NULL END;

  INSERT INTO public.transfers (
    company_id, tracking_code, origin_location_id, destination_location_id,
    status, sender_user_id, transport_carrier, transport_vehicle_plate,
    transport_driver_name, notes, remito_number, dispatched_at, qr_token
  ) VALUES (
    p_company_id, p_tracking_code, p_origin_location_id, p_destination_location_id,
    v_status, COALESCE(p_sender_user_id, v_uid), p_transport_carrier,
    p_transport_vehicle_plate, p_transport_driver_name, p_notes, p_remito_number,
    v_dispatched_at,
    COALESCE(p_qr_token, encode(gen_random_bytes(24), 'hex'))
  )
  RETURNING id INTO v_transfer_id;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(item_id uuid, quantity integer)
  LOOP
    IF v_item.quantity IS NULL OR v_item.quantity <= 0 THEN
      RAISE EXCEPTION 'invalid quantity for item %', v_item.item_id;
    END IF;

    INSERT INTO public.transfer_items (transfer_id, item_id, requested_qty, dispatched_qty, status)
    VALUES (v_transfer_id, v_item.item_id, v_item.quantity, v_item.quantity, 'pendiente');

    IF p_dispatch_immediately THEN
      SELECT quantity INTO v_stock_qty
      FROM public.location_stock
      WHERE location_id = p_origin_location_id AND item_id = v_item.item_id
      FOR UPDATE;

      IF v_stock_qty IS NULL OR v_stock_qty < v_item.quantity THEN
        RAISE EXCEPTION 'insufficient stock for item % at origin (available: %)',
          v_item.item_id, COALESCE(v_stock_qty, 0);
      END IF;

      UPDATE public.location_stock
      SET quantity = quantity - v_item.quantity, updated_at = now()
      WHERE location_id = p_origin_location_id AND item_id = v_item.item_id;

      INSERT INTO public.movements_log (
        company_id, item_id, movement_type, quantity,
        from_location_id, to_location_id, responsible_user_id,
        related_document_id, notes
      ) VALUES (
        p_company_id, v_item.item_id, 'transferencia_despacho', v_item.quantity,
        p_origin_location_id, p_destination_location_id, COALESCE(p_sender_user_id, v_uid),
        p_tracking_code, 'Despacho de transferencia ' || p_tracking_code
      );
    END IF;
  END LOOP;

  RETURN v_transfer_id;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_transfer(uuid, uuid, uuid, text, jsonb, text, text, text, text, text, boolean, uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.dispatch_transfer(uuid, uuid, uuid, text, jsonb, text, text, text, text, text, boolean, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.receive_transfer(
  p_transfer_id uuid,
  p_received_items jsonb,
  p_exceptions jsonb DEFAULT '[]'::jsonb,
  p_receiver_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_transfer public.transfers%ROWTYPE;
  v_caller_company uuid;
  v_item record;
  v_ti record;
  v_has_differences boolean := false;
  v_final_status text;
  v_item_status text;
  v_ex record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT company_id INTO v_caller_company FROM public.profiles WHERE id = v_uid;

  SELECT * INTO v_transfer FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'transfer not found';
  END IF;

  IF v_caller_company IS DISTINCT FROM v_transfer.company_id THEN
    RAISE EXCEPTION 'forbidden: caller does not belong to company' USING ERRCODE = '42501';
  END IF;

  IF NOT public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden: role cannot receive transfers' USING ERRCODE = '42501';
  END IF;

  -- Idempotent: already received
  IF v_transfer.status IN ('recibida', 'recibida_con_diferencias') THEN
    RETURN jsonb_build_object('success', true, 'status', v_transfer.status,
                              'has_exceptions', v_transfer.status = 'recibida_con_diferencias',
                              'already_received', true);
  END IF;

  IF v_transfer.status NOT IN ('borrador', 'preparada', 'despachada', 'en_transito') THEN
    RAISE EXCEPTION 'transfer cannot be received from status %', v_transfer.status;
  END IF;

  IF p_received_items IS NULL OR jsonb_array_length(p_received_items) = 0 THEN
    RAISE EXCEPTION 'at least one received item is required';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_received_items)
               AS x(item_id uuid, dispatched_qty integer, received_qty integer)
  LOOP
    IF v_item.received_qty IS NULL OR v_item.received_qty < 0 THEN
      RAISE EXCEPTION 'invalid received_qty for item %', v_item.item_id;
    END IF;
    IF v_item.received_qty IS DISTINCT FROM v_item.dispatched_qty THEN
      v_has_differences := true;
    END IF;
  END LOOP;

  IF p_exceptions IS NOT NULL AND jsonb_array_length(p_exceptions) > 0 THEN
    v_has_differences := true;
  END IF;

  v_final_status := CASE WHEN v_has_differences THEN 'recibida_con_diferencias' ELSE 'recibida' END;

  UPDATE public.transfers
  SET status = v_final_status,
      receiver_user_id = COALESCE(v_uid, p_receiver_user_id),
      received_at = now(),
      updated_at = now()
  WHERE id = p_transfer_id;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_received_items)
               AS x(item_id uuid, dispatched_qty integer, received_qty integer, difference_notes text)
  LOOP
    SELECT * INTO v_ti
    FROM public.transfer_items
    WHERE transfer_id = p_transfer_id AND item_id = v_item.item_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'item % is not part of transfer %', v_item.item_id, p_transfer_id;
    END IF;

    v_item_status := CASE
      WHEN v_item.received_qty = v_item.dispatched_qty THEN 'ok'
      WHEN v_item.received_qty < v_item.dispatched_qty THEN 'faltante'
      ELSE 'sobrante'
    END;

    UPDATE public.transfer_items
    SET received_qty = v_item.received_qty,
        status = v_item_status,
        difference_notes = v_item.difference_notes
    WHERE id = v_ti.id;

    IF v_item.received_qty > 0 THEN
      INSERT INTO public.location_stock (company_id, location_id, item_id, quantity, updated_at)
      VALUES (v_transfer.company_id, v_transfer.destination_location_id, v_item.item_id, v_item.received_qty, now())
      ON CONFLICT (location_id, item_id)
      DO UPDATE SET quantity = public.location_stock.quantity + EXCLUDED.quantity,
                    updated_at = now();

      INSERT INTO public.movements_log (
        company_id, item_id, movement_type, quantity,
        from_location_id, to_location_id, responsible_user_id,
        related_document_id, notes
      ) VALUES (
        v_transfer.company_id, v_item.item_id, 'transferencia_recepcion', v_item.received_qty,
        v_transfer.origin_location_id, v_transfer.destination_location_id, v_uid,
        v_transfer.tracking_code,
        'Recepción física de transferencia ' || v_transfer.tracking_code || ' (' || v_item_status || ')'
      );
    END IF;
  END LOOP;

  IF p_exceptions IS NOT NULL THEN
    FOR v_ex IN SELECT * FROM jsonb_to_recordset(p_exceptions)
                AS x(item_id uuid, exception_type text, declared_qty integer,
                     actual_qty integer, photo_evidence_url text, notes text)
    LOOP
      INSERT INTO public.transfer_exceptions (
        company_id, transfer_id, item_id, exception_type,
        declared_qty, actual_qty, difference, photo_evidence_url,
        notes, reported_by, resolved, created_at
      ) VALUES (
        v_transfer.company_id, p_transfer_id, v_ex.item_id, v_ex.exception_type,
        COALESCE(v_ex.declared_qty, 0), COALESCE(v_ex.actual_qty, 0),
        COALESCE(v_ex.actual_qty, 0) - COALESCE(v_ex.declared_qty, 0),
        v_ex.photo_evidence_url, v_ex.notes, v_uid, false, now()
      );
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'status', v_final_status,
    'has_exceptions', v_has_differences,
    'already_received', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.receive_transfer(uuid, jsonb, jsonb, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.receive_transfer(uuid, jsonb, jsonb, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.adjust_location_stock(
  p_company_id uuid,
  p_location_id uuid,
  p_item_id uuid,
  p_new_quantity integer,
  p_reason text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_caller_company uuid;
  v_prev_qty integer;
  v_difference integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT company_id INTO v_caller_company FROM public.profiles WHERE id = v_uid;
  IF v_caller_company IS DISTINCT FROM p_company_id THEN
    RAISE EXCEPTION 'forbidden: caller does not belong to company' USING ERRCODE = '42501';
  END IF;

  IF NOT public.caller_has_role(ARRAY['owner','admin','responsable']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden: role cannot adjust inventory' USING ERRCODE = '42501';
  END IF;

  IF p_new_quantity IS NULL OR p_new_quantity < 0 THEN
    RAISE EXCEPTION 'new quantity must be >= 0';
  END IF;

  SELECT quantity INTO v_prev_qty
  FROM public.location_stock
  WHERE location_id = p_location_id AND item_id = p_item_id
  FOR UPDATE;

  v_prev_qty := COALESCE(v_prev_qty, 0);
  v_difference := p_new_quantity - v_prev_qty;

  INSERT INTO public.location_stock (company_id, location_id, item_id, quantity, updated_at)
  VALUES (p_company_id, p_location_id, p_item_id, p_new_quantity, now())
  ON CONFLICT (location_id, item_id)
  DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now();

  INSERT INTO public.movements_log (
    company_id, item_id, movement_type, quantity,
    to_location_id, responsible_user_id, notes
  ) VALUES (
    p_company_id, p_item_id, 'ajuste_inventario', v_difference,
    p_location_id, COALESCE(v_uid, p_user_id),
    'Ajuste manual de inventario: ' || COALESCE(p_reason, 'sin motivo') ||
    ' (de ' || v_prev_qty || ' a ' || p_new_quantity || ')'
  );

  RETURN jsonb_build_object('success', true, 'previous_quantity', v_prev_qty, 'new_quantity', p_new_quantity);
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_location_stock(uuid, uuid, uuid, integer, text, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.adjust_location_stock(uuid, uuid, uuid, integer, text, uuid) TO authenticated;
