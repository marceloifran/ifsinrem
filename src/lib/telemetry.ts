import { supabase } from "@/integrations/supabase/client";

/**
 * OPS-01: fire-and-forget product telemetry.
 * Events are aggregated per tenant (company_id) and must never contain PII:
 * no user names, DNI, emails or free-text user input in `properties`.
 */
export type ProductEventName =
  | "epp_delivery_created"
  | "epp_delivery_signed"
  | "transfer_dispatched"
  | "transfer_received"
  | "transfer_exception_reported"
  | "employee_created"
  | "epp_item_created"
  | "inventory_item_created"
  | "location_created"
  | "user_invited"
  | "report_exported";

export function trackEvent(
  companyId: string | null | undefined,
  eventName: ProductEventName,
  properties: Record<string, string | number | boolean | null> = {}
): void {
  if (!companyId) return;
  // Fire-and-forget: telemetry must never break the user flow
  (supabase as any)
    .from("product_events")
    .insert({ company_id: companyId, event_name: eventName, properties })
    .then(({ error }: any) => {
      if (error) console.warn("[telemetry] insert failed:", error.message);
    });
}
