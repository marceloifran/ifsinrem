-- ====================================================================
-- MIGRATION: Product telemetry (OPS-01)
-- Per-tenant product events for activation/adoption metrics.
-- NO PII: no user_id, no names, no free-text payloads from users.
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.product_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  event_name  TEXT NOT NULL,
  properties  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_events_company_time
  ON public.product_events(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_events_name
  ON public.product_events(event_name);

ALTER TABLE public.product_events ENABLE ROW LEVEL SECURITY;

-- Any company member can emit events for their own tenant
CREATE POLICY "Company members can emit product events"
  ON public.product_events FOR INSERT TO authenticated
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- Only owner/admin can read analytics
CREATE POLICY "Owners and admins can view product events"
  ON public.product_events FOR SELECT TO authenticated
  USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND public.caller_has_role(ARRAY['owner','admin']::app_role[])
  );

-- Aggregated per-tenant metrics for owner/admin (no row-level PII exposed)
CREATE OR REPLACE FUNCTION public.get_tenant_product_metrics(p_company_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_caller_company uuid;
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT company_id INTO v_caller_company FROM public.profiles WHERE id = v_uid;
  IF v_caller_company IS DISTINCT FROM p_company_id THEN
    RAISE EXCEPTION 'forbidden: caller does not belong to company' USING ERRCODE = '42501';
  END IF;

  IF NOT public.caller_has_role(ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden: role cannot view product metrics' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'events_30d', COALESCE((
      SELECT jsonb_object_agg(event_name, cnt) FROM (
        SELECT event_name, count(*) AS cnt
        FROM public.product_events
        WHERE company_id = p_company_id
          AND created_at >= now() - interval '30 days'
        GROUP BY event_name
      ) s
    ), '{}'::jsonb),
    'totals', jsonb_build_object(
      'deliveries_signed', (SELECT count(*) FROM public.epp_deliveries WHERE company_id = p_company_id AND status = 'firmado'),
      'deliveries_total',   (SELECT count(*) FROM public.epp_deliveries WHERE company_id = p_company_id),
      'transfers_received', (SELECT count(*) FROM public.transfers WHERE company_id = p_company_id AND status IN ('recibida','recibida_con_diferencias')),
      'transfers_total',    (SELECT count(*) FROM public.transfers WHERE company_id = p_company_id),
      'employees',          (SELECT count(*) FROM public.employees WHERE company_id = p_company_id),
      'first_operation_at', (SELECT min(created_at) FROM public.product_events WHERE company_id = p_company_id)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_tenant_product_metrics(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.get_tenant_product_metrics(uuid) TO authenticated;
