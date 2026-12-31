import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ success: false, error: "No autorizado: falta token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: callerUser }, error: authError } = await callerClient.auth.getUser();
    if (authError || !callerUser) {
      return new Response(JSON.stringify({ success: false, error: "No autorizado: token inválido" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const { delivery_id, signature_path, ip_address, geolocation, device_info } = body;

    if (!delivery_id || !signature_path) {
      return new Response(
        JSON.stringify({ success: false, error: "Faltan parámetros: delivery_id y signature_path" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Load the delivery and verify the caller belongs to the same company
    const { data: delivery, error: deliveryError } = await supabaseAdmin
      .from("epp_deliveries")
      .select("id, company_id, employee_id, epp_item_id, quantity, delivery_date, status")
      .eq("id", delivery_id)
      .single();

    if (deliveryError || !delivery) {
      return new Response(JSON.stringify({ success: false, error: "Entrega no encontrada" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (delivery.status === "firmado") {
      return new Response(JSON.stringify({ success: false, error: "La entrega ya está firmada" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: callerProfile } = await supabaseAdmin
      .from("profiles")
      .select("company_id")
      .eq("id", callerUser.id)
      .single();

    if (!callerProfile || callerProfile.company_id !== delivery.company_id) {
      return new Response(JSON.stringify({ success: false, error: "No autorizado para firmar esta entrega" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Only accept signature objects inside the signatures bucket for this delivery
    const expectedPrefix = `signatures/${delivery_id}`;
    if (typeof signature_path !== "string" || !signature_path.startsWith(expectedPrefix)) {
      return new Response(JSON.stringify({ success: false, error: "Ruta de firma inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Download the full signature file and hash ALL of its bytes server-side
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from("signatures")
      .download(signature_path);

    if (downloadError || !fileData) {
      return new Response(JSON.stringify({ success: false, error: "No se pudo leer el archivo de firma" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fileBytes = await fileData.arrayBuffer();
    const signatureSha256 = await sha256Hex(fileBytes);

    // Canonical payload v1: stable, versioned, covers the full evidence
    const signedAt = new Date().toISOString();
    const serverIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || ip_address || null;
    const canonicalPayload = [
      "ifsinrem-signature-v1",
      `delivery_id=${delivery.id}`,
      `employee_id=${delivery.employee_id}`,
      `epp_item_id=${delivery.epp_item_id}`,
      `quantity=${delivery.quantity}`,
      `delivery_date=${delivery.delivery_date}`,
      `signed_at=${signedAt}`,
      `ip=${serverIp || ""}`,
      `geo=${geolocation || ""}`,
      `device=${device_info || ""}`,
      `signature_sha256=${signatureSha256}`,
    ].join("|");

    const payloadHash = await sha256Hex(canonicalPayload);

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("epp_deliveries")
      .update({
        signature_path,
        status: "firmado",
        signed_at: signedAt,
        ip_address: serverIp,
        geolocation: geolocation || null,
        device_info: device_info || null,
        signature_sha256: signatureSha256,
        hash_sha256: payloadHash,
        hash_algorithm: "sha256",
        hash_payload_version: "v1",
      })
      .eq("id", delivery_id)
      .select("*, employee:employees(name, dni_cuil, job_title), epp_item:inventory_items(name, category, metadata)")
      .single();

    if (updateError) {
      console.error("sign-delivery update error:", updateError);
      return new Response(JSON.stringify({ success: false, error: "No se pudo registrar la firma" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // OPS-01: product telemetry (no PII — event + tenant only)
    await supabaseAdmin.from("product_events").insert({
      company_id: delivery.company_id,
      event_name: "epp_delivery_signed",
      properties: { quantity: delivery.quantity },
    });

    return new Response(JSON.stringify({ success: true, delivery: updated }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("sign-delivery unexpected error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : "unknown_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
