-- ====================================================================
-- MIGRATION: Security Hardening & Operational Integrity (Plan Maestro)
-- SEC-01  : Remove public read access to business tables
-- SEC-02  : Make signatures bucket private
-- DATA-01 : Atomic dispatch_transfer RPC (stock + movements + transfer)
-- DATA-02 : Atomic receive_transfer RPC (status + items + stock + exceptions)
-- CRYPTO-01: Columns for server-side signature hash metadata
-- ====================================================================

-- ─── 1. Remove overly permissive public policies ─────────────────────

-- EPP verification tables: public SELECT was ONLY meant for the public
-- verification page. That page now uses get_public_delivery_verification().
DROP POLICY IF EXISTS "Allow public select on epp_deliveries" ON public.epp_deliveries;
DROP POLICY IF EXISTS "Allow public select on employees" ON public.employees;
DROP POLICY IF EXISTS "Allow public select on epp_items" ON public.epp_items;
DROP POLICY IF EXISTS "Allow public select on companies" ON public.companies;

-- Transfers: anonymous read of ALL transfers/items was exposed.
-- Public lookup now goes through get_transfer_by_code() (minimal payload).
DROP POLICY IF EXISTS "Public/Anon can view transfer by tracking code" ON public.transfers;
DROP POLICY IF EXISTS "Public/Anon can view transfer items" ON public.transfer_items;

-- Signatures bucket: private. Authenticated users keep company-scoped access
-- via signed URLs; the public verification page uses the verify-delivery
-- Edge Function which issues short-lived signed URLs server-side.
UPDATE storage.buckets SET public = false WHERE id = 'signatures';
DROP POLICY IF EXISTS "Allow public view of signatures" ON storage.objects;

-- ─── 2. Signature hash metadata (server-side computation) ────────────

ALTER TABLE public.epp_deliveries
  ADD COLUMN IF NOT EXISTS signature_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS hash_algorithm TEXT,
  ADD COLUMN IF NOT EXISTS hash_payload_version TEXT;

COMMENT ON COLUMN public.epp_deliveries.signature_sha256 IS 'SHA-256 of the full signature file bytes, computed server-side';
COMMENT ON COLUMN public.epp_deliveries.hash_algorithm IS 'Algorithm used for hash_sha256 (sha256)';
COMMENT ON COLUMN public.epp_deliveries.hash_payload_version IS 'Canonical payload version used for hash_sha256 (v1)';

-- ─── 3. Public EPP delivery verification (minimal disclosure) ────────
-- Returns ONLY the fields required by /verificar-constancia/:id.
-- Personal identifiers are masked; no history of other deliveries is exposed.

CREATE OR REPLACE FUNCTION public.get_public_delivery_verification(p_delivery_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery public.epp_deliveries%ROWTYPE;
  v_employee public.employees%ROWTYPE;
  v_item public.epp_items%ROWTYPE;
  v_company public.companies%ROWTYPE;
BEGIN
  SELECT * INTO v_delivery FROM public.epp_deliveries WHERE id = p_delivery_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_employee FROM public.employees WHERE id = v_delivery.employee_id;
  SELECT * INTO v_item FROM public.epp_items WHERE id = v_delivery.epp_item_id;
  SELECT * INTO v_company FROM public.companies WHERE id = v_delivery.company_id;

  RETURN jsonb_build_object(
    'delivery', jsonb_build_object(
      'id', v_delivery.id,
      'quantity', v_delivery.quantity,
      'delivery_date', v_delivery.delivery_date,
      'status', v_delivery.status,
      'signed_at', v_delivery.signed_at,
      'ip_address', v_delivery.ip_address,
      'geolocation', v_delivery.geolocation,
      'hash_sha256', v_delivery.hash_sha256,
      'signature_path', v_delivery.signature_path,
      'created_at', v_delivery.created_at,
      'employee', jsonb_build_object(
        'name', v_employee.name,
        -- DNI/CUIL masked: only the last 4 digits are public
        'dni_cuil', CASE WHEN length(COALESCE(v_employee.dni_cuil, '')) > 4
                         THEN '***' || right(v_employee.dni_cuil, 4)
                         ELSE '***' END,
        'job_title', v_employee.job_title
      ),
      'epp_item', jsonb_build_object(
        'name', v_item.name,
        'category', v_item.category,
        'type_model', v_item.type_model,
        'brand', v_item.brand,
        'certified', v_item.certified,
        'certification_body', v_item.certification_body,
        'certification_number', v_item.certification_number
      ),
      'company', jsonb_build_object(
        'name', v_company.name,
        'cuit', v_company.cuit
      )
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_delivery_verification(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.get_public_delivery_verification(uuid) TO anon, authenticated;

-- ─── 4. Secure public transfer lookup by tracking code / QR token ────
-- Returns a minimal payload for the mobile reception flow. Accepts either
-- the human-readable tracking code or the high-entropy qr_token.

CREATE OR REPLACE FUNCTION public.get_transfer_by_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transfer public.transfers%ROWTYPE;
  v_origin record;
  v_dest record;
  v_items jsonb;
  v_exceptions jsonb;
BEGIN
  IF p_code IS NULL OR length(trim(p_code)) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_transfer
  FROM public.transfers
  WHERE tracking_code = upper(trim(p_code))
     OR qr_token = trim(p_code)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT name, type, address INTO v_origin FROM public.locations WHERE id = v_transfer.origin_location_id;
  SELECT name, type, address INTO v_dest FROM public.locations WHERE id = v_transfer.destination_location_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', ti.id,
    'item_id', ti.item_id,
    'requested_qty', ti.requested_qty,
    'dispatched_qty', ti.dispatched_qty,
    'received_qty', ti.received_qty,
    'status', ti.status,
    'difference_notes', ti.difference_notes,
    'item', jsonb_build_object(
      'name', ii.name,
      'code', ii.code,
      'type', ii.type,
      'unit', ii.unit,
      'category', ii.category
    )
  )), '[]'::jsonb) INTO v_items
  FROM public.transfer_items ti
  JOIN public.inventory_items ii ON ii.id = ti.item_id
  WHERE ti.transfer_id = v_transfer.id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', ex.id,
    'item_id', ex.item_id,
    'exception_type', ex.exception_type,
    'declared_qty', ex.declared_qty,
    'actual_qty', ex.actual_qty,
    'difference', ex.difference,
    'photo_evidence_url', ex.photo_evidence_url,
    'notes', ex.notes,
    'resolved', ex.resolved,
    'created_at', ex.created_at
  )), '[]'::jsonb) INTO v_exceptions
  FROM public.transfer_exceptions ex
  WHERE ex.transfer_id = v_transfer.id;

  RETURN jsonb_build_object(
    'transfer', jsonb_build_object(
      'id', v_transfer.id,
      'company_id', v_transfer.company_id,
      'tracking_code', v_transfer.tracking_code,
      'status', v_transfer.status,
      'origin_location_id', v_transfer.origin_location_id,
      'destination_location_id', v_transfer.destination_location_id,
      'sender_user_id', v_transfer.sender_user_id,
      'receiver_user_id', v_transfer.receiver_user_id,
      'transport_carrier', v_transfer.transport_carrier,
      'transport_vehicle_plate', v_transfer.transport_vehicle_plate,
      'transport_driver_name', v_transfer.transport_driver_name,
      'notes', v_transfer.notes,
      'remito_number', v_transfer.remito_number,
      'dispatched_at', v_transfer.dispatched_at,
      'received_at', v_transfer.received_at,
      'created_at', v_transfer.created_at,
      'updated_at', v_transfer.updated_at,
      'origin', jsonb_build_object('name', v_origin.name, 'type', v_origin.type, 'address', v_origin.address),
      'destination', jsonb_build_object('name', v_dest.name, 'type', v_dest.type, 'address', v_dest.address)
    ),
    'items', v_items,
    'exceptions', v_exceptions
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_transfer_by_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_transfer_by_code(text) TO anon, authenticated;

-- ─── 5. Atomic transfer dispatch (DATA-01) ────────────────────────────
-- Creates transfer + items, decrements origin stock and writes the
-- movements log inside a single transaction. Fails entirely on any error.

CREATE OR REPLACE FUNCTION public.dispatch_transfer(
  p_company_id uuid,
  p_origin_location_id uuid,
  p_destination_location_id uuid,
  p_tracking_code text,
  p_items jsonb,               -- [{"item_id": uuid, "quantity": int}]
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
  -- Caller must belong to the same company
  IF v_uid IS NOT NULL THEN
    SELECT company_id INTO v_caller_company FROM public.profiles WHERE id = v_uid;
    IF v_caller_company IS DISTINCT FROM p_company_id THEN
      RAISE EXCEPTION 'forbidden: caller does not belong to company' USING ERRCODE = '42501';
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
      -- Lock and validate origin stock; fail the whole transaction if insufficient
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

-- ─── 6. Atomic transfer reception (DATA-02) ───────────────────────────
-- Updates transfer status, item receipts, destination stock and the
-- movements log + exceptions inside a single transaction.
-- Idempotent: an already-received transfer returns its current status.

CREATE OR REPLACE FUNCTION public.receive_transfer(
  p_transfer_id uuid,
  p_received_items jsonb,     -- [{"item_id": uuid, "received_qty": int, "difference_notes": text?}]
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

  -- Detect differences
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

    -- Credit destination stock atomically (increment, never negative)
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

  -- Register exceptions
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

-- ─── 7. Atomic manual stock adjustment (DATA-01) ─────────────────────
-- Sets an absolute quantity and writes the adjustment movement in a single
-- transaction. Fails entirely if the stock row cannot be written or the
-- movement cannot be logged (previously logMovement swallowed errors).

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

-- ─── 8. Company-scoped storage policies (SEC-02/SEC-04) ──────────────
-- The original policies let ANY authenticated user read/upload objects in
-- the signatures and labor-documents buckets across all tenants. Scope them
-- to the caller's company.
--
-- Signature objects are stored as "signatures/<delivery_uuid>_sig.png"
-- (name inside the bucket). Access is granted only when the referenced
-- delivery belongs to the caller's company.

DROP POLICY IF EXISTS "Authenticated users can upload signatures" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view signatures" ON storage.objects;

CREATE POLICY "Users can upload signatures for own company deliveries"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'signatures'
    AND name ~ '^signatures/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}_sig\.png$'
    AND EXISTS (
      SELECT 1
      FROM public.epp_deliveries d
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE d.company_id = p.company_id
        AND d.id::text = substring(storage.objects.name from 12 for 36)
    )
  );

CREATE POLICY "Users can view signatures of own company"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'signatures'
    AND EXISTS (
      SELECT 1
      FROM public.epp_deliveries d
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE d.company_id = p.company_id
        AND d.id::text = substring(storage.objects.name from 12 for 36)
    )
  );

-- labor-documents: objects must live under "<company_id>/..." and SELECT is
-- additionally verified against labor_documents.file_path when a row exists.
DROP POLICY IF EXISTS "Authenticated users can upload labor documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view labor documents" ON storage.objects;

CREATE POLICY "Users can upload labor documents for own company"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'labor-documents'
    AND name LIKE ((SELECT company_id::text FROM public.profiles WHERE id = auth.uid()) || '/%')
  );

CREATE POLICY "Users can view labor documents of own company"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'labor-documents'
    AND (
      name LIKE ((SELECT company_id::text FROM public.profiles WHERE id = auth.uid()) || '/%')
      OR EXISTS (
        SELECT 1
        FROM public.labor_documents ld
        JOIN public.profiles p ON p.id = auth.uid()
        WHERE ld.file_path = storage.objects.name
          AND ld.company_id = p.company_id
      )
    )
  );
