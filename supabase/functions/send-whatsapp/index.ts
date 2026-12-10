import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface WhatsAppRequest {
  to: string;
  userName: string;
  obligationName: string;
  daysUntilDue: number;
  dueDate: string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ─── Authorization ────────────────────────────────────────────────
    // Accepts the service role key (internal cron/jobs) or a valid user JWT.
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

    if (!(bearer.length > 0 && bearer === supabaseServiceKey)) {
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: callerUser }, error: callerAuthError } = await callerClient.auth.getUser();
      if (callerAuthError || !callerUser) {
        return new Response(
          JSON.stringify({ success: false, error: "No autorizado: token inválido" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }
    // ─── End authorization ────────────────────────────────────────────

    const { to, userName, obligationName, daysUntilDue, dueDate }: WhatsAppRequest = await req.json();

    console.log(`Sending WhatsApp to ${to} for obligation "${obligationName}"`);

    // Determine message based on days until due
    const isOverdue = daysUntilDue < 0;
    const isDueToday = daysUntilDue === 0;
    const absDays = Math.abs(daysUntilDue);

    const formattedDate = new Date(dueDate).toLocaleDateString('es-ES', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    let emoji: string;
    let statusText: string;
    let urgencyText: string;

    if (isOverdue) {
      emoji = "🚨";
      statusText = `*VENCIDA* hace ${absDays} día${absDays !== 1 ? 's' : ''}`;
      urgencyText = "¡Requiere atención inmediata!";
    } else if (isDueToday) {
      emoji = "⚠️";
      statusText = "*¡Vence HOY!*";
      urgencyText = "¡Toma acción ahora!";
    } else if (daysUntilDue <= 7) {
      emoji = "⚠️";
      statusText = `Vence en *${daysUntilDue} días*`;
      urgencyText = "Por favor, revísala pronto.";
    } else {
      emoji = "📅";
      statusText = `Vence en *${daysUntilDue} días*`;
      urgencyText = "Aún tienes tiempo, pero no lo dejes pasar.";
    }

    const message = `${emoji} *Recordatorio de IfsinRem*

Hola *${userName}*,

La obligación *"${obligationName}"* ${statusText}.

📆 Fecha de vencimiento: ${formattedDate}

${urgencyText}

_Este es un mensaje automático del sistema IfsinRem._`;

    // Format phone number for WhatsApp
    let formattedPhone = to.replace(/\D/g, ''); // Remove non-digits
    if (!formattedPhone.startsWith('54')) {
      formattedPhone = '54' + formattedPhone;
    }

    console.log(`WhatsApp message prepared for ${formattedPhone}: ${message}`);

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Notificación de WhatsApp procesada exitosamente',
        to: formattedPhone,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error) {
    console.error("Error in send-whatsapp:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Error desconocido",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
});
