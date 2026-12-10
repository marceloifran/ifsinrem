-- ====================================================================
-- MIGRATION: Canonical inventory model (DATA-03)
-- Unifies epp_items into inventory_items (type='epp').
--
-- The 20260921 migration already copied epp_items rows into
-- inventory_items preserving the same UUIDs and seeded location_stock at
-- the default location. This migration:
--   1. Syncs any drift (rows created/updated in epp_items afterwards)
--   2. Moves EPP-specific attributes into inventory_items.metadata
--   3. Ensures location_stock exists at the default location
--   4. Repoints epp_deliveries.epp_item_id FK to inventory_items
--   5. Updates get_public_delivery_verification to read inventory_items
--
-- epp_items is kept as a deprecated table (no drops) for rollback safety.
-- ====================================================================

-- ─── 1. Sync drift: update inventory_items from epp_items ────────────
UPDATE public.inventory_items ii
SET name        = e.name,
    description = e.description,
    category    = COALESCE(e.category, ii.category),
    metadata    = COALESCE(ii.metadata, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
                    'type_model',           e.type_model,
                    'brand',                e.brand,
                    'certified',            e.certified,
                    'certification_body',   e.certification_body,
                    'certification_number', e.certification_number
                  )),
    updated_at  = now()
FROM public.epp_items e
WHERE ii.id = e.id
  AND ii.type = 'epp';

-- ─── 2. Insert epp_items missing from inventory_items ────────────────
INSERT INTO public.inventory_items (
  id, company_id, name, description, type, category, unit,
  min_global_stock, metadata, status, created_at, updated_at
)
SELECT
  e.id,
  e.company_id,
  e.name,
  e.description,
  'epp',
  COALESCE(e.category, 'otro'),
  'unidad',
  5,
  jsonb_strip_nulls(jsonb_build_object(
    'type_model',           e.type_model,
    'brand',                e.brand,
    'certified',            e.certified,
    'certification_body',   e.certification_body,
    'certification_number', e.certification_number
  )),
  'activo',
  e.created_at,
  e.updated_at
FROM public.epp_items e
WHERE NOT EXISTS (SELECT 1 FROM public.inventory_items ii WHERE ii.id = e.id)
ON CONFLICT (id) DO NOTHING;

-- ─── 3. Ensure default location exists per company ───────────────────
-- Companies with locations but none marked default get their first
-- location promoted; companies without any location get a seeded one.
UPDATE public.locations l
SET is_default = true, updated_at = now()
WHERE l.id = (
  SELECT l2.id FROM public.locations l2
  WHERE l2.company_id = l.company_id
    AND NOT EXISTS (
      SELECT 1 FROM public.locations l3
      WHERE l3.company_id = l.company_id AND l3.is_default
    )
  ORDER BY l2.created_at ASC
  LIMIT 1
)
AND NOT EXISTS (
  SELECT 1 FROM public.locations l4
  WHERE l4.company_id = l.company_id AND l4.is_default
);

INSERT INTO public.locations (company_id, name, code, type, is_default, status)
SELECT c.id, 'Sede Central / Depósito Principal', 'DEP-01', 'central', true, 'activo'
FROM public.companies c
WHERE NOT EXISTS (
  SELECT 1 FROM public.locations l WHERE l.company_id = c.id
);

-- ─── 4. Seed location_stock at default location where missing ────────
INSERT INTO public.location_stock (company_id, location_id, item_id, quantity, min_stock)
SELECT
  e.company_id,
  l.id,
  e.id,
  COALESCE(e.stock, 0),
  5
FROM public.epp_items e
JOIN public.locations l
  ON l.company_id = e.company_id AND l.is_default = true
WHERE NOT EXISTS (
  SELECT 1 FROM public.location_stock ls
  WHERE ls.location_id = l.id AND ls.item_id = e.id
)
ON CONFLICT (location_id, item_id) DO NOTHING;

-- ─── 5. Repoint epp_deliveries.epp_item_id FK to inventory_items ─────
-- Same UUIDs, so no data rewrite is needed. ON DELETE RESTRICT prevents
-- cascading deletion of delivery history when an item is removed.
ALTER TABLE public.epp_deliveries
  DROP CONSTRAINT IF EXISTS epp_deliveries_epp_item_id_fkey;

ALTER TABLE public.epp_deliveries
  ADD CONSTRAINT epp_deliveries_epp_item_id_fkey
  FOREIGN KEY (epp_item_id) REFERENCES public.inventory_items(id)
  ON DELETE RESTRICT;

-- Deprecate the old table (kept for rollback safety, no longer written)
COMMENT ON TABLE public.epp_items IS 'DEPRECATED: canonical catalog is inventory_items (type=epp). Do not write here.';

-- ─── 6. Update public verification RPC for inventory_items ───────────
CREATE OR REPLACE FUNCTION public.get_public_delivery_verification(p_delivery_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery public.epp_deliveries%ROWTYPE;
  v_employee public.employees%ROWTYPE;
  v_item public.inventory_items%ROWTYPE;
  v_company public.companies%ROWTYPE;
BEGIN
  SELECT * INTO v_delivery FROM public.epp_deliveries WHERE id = p_delivery_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_employee FROM public.employees WHERE id = v_delivery.employee_id;
  SELECT * INTO v_item FROM public.inventory_items WHERE id = v_delivery.epp_item_id;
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
        'dni_cuil', CASE WHEN length(COALESCE(v_employee.dni_cuil, '')) > 4
                         THEN '***' || right(v_employee.dni_cuil, 4)
                         ELSE '***' END,
        'job_title', v_employee.job_title
      ),
      'epp_item', jsonb_build_object(
        'name', v_item.name,
        'category', v_item.category,
        'type_model', v_item.metadata->>'type_model',
        'brand', v_item.metadata->>'brand',
        'certified', v_item.metadata->>'certified',
        'certification_body', v_item.metadata->>'certification_body',
        'certification_number', v_item.metadata->>'certification_number'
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
