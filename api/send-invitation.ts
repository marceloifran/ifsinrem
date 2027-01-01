// Función de Vercel: manda por Resend el correo de una invitación pendiente.
// Solo recibe el token. El destinatario y la empresa salen de la base, así que
// no sirve para escribirle a cualquiera. Variables en Vercel:
//   RESEND_API_KEY      obligatoria
//   RESEND_FROM_EMAIL   opcional, de un dominio verificado en Resend
//   SITE_URL            opcional

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://rrxdlswuqwhoeojcksvs.supabase.co";
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
const SITE_URL = (process.env.SITE_URL || "https://www.ifsinrem.site").replace(/\/$/, "");
const DEFAULT_FROM = "ifsinrem <no-reply@ifsinrem.site>";

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function invitationEmail(company: string, link: string) {
  const name = escapeHtml(company);
  const href = escapeHtml(link);
  return {
    subject: `Te invitaron a ${company.replace(/\s+/g, " ").trim()} en ifsinrem`,
    text: `${company} te invitó a usar ifsinrem.\n\nCreá tu cuenta desde este enlace:\n${link}\n\nEl enlace es personal y sirve una sola vez. Si no esperabas esta invitación, ignorá este correo.`,
    html: `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F4F6F4;color:#101312;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F6F4"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border-radius:20px"><tr><td style="padding:36px 32px">
<p style="margin:0 0 28px;font-size:18px;font-weight:600"><img src="${SITE_URL}/logo.png" width="32" height="32" alt="" style="vertical-align:middle;border-radius:9px;margin-right:10px">ifsinrem</p>
<h1 style="margin:0 0 14px;font-size:28px;line-height:1.15;letter-spacing:-0.03em;font-weight:600">Te invitaron a ${name}</h1>
<p style="margin:0 0 26px;font-size:16px;line-height:1.55;color:#4A524E">Creá tu cuenta para entrar al sistema de entregas de EPP, stock y traslados de la empresa.</p>
<p style="margin:0 0 26px"><a href="${href}" style="display:inline-block;background:#101312;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600;padding:14px 24px;border-radius:12px">Crear mi cuenta</a></p>
<p style="margin:0 0 6px;font-size:14px;line-height:1.5;color:#68716C">Si el botón no abre, copiá este enlace:</p>
<p style="margin:0 0 26px;font-size:14px;line-height:1.5;word-break:break-all"><a href="${href}" style="color:#101312">${href}</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#68716C">El enlace es personal y sirve una sola vez. Si no esperabas esta invitación, ignorá este correo.</p>
</td></tr></table></td></tr></table></body></html>`,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = req.body?.token;
  if (typeof token !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) {
    return res.status(400).json({ error: "token" });
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("Falta RESEND_API_KEY en las variables de entorno de Vercel");
    return res.status(503).json({ error: "not_configured" });
  }

  try {
    const lookup = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_invitation`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    if (!lookup.ok) throw new Error(`get_invitation respondió ${lookup.status}`);
    const invitation = (await lookup.json()) as { email: string; company_name: string } | null;
    if (!invitation) return res.status(404).json({ error: "invitation" });

    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // Como mucho un correo por minuto para cada invitación
        "Idempotency-Key": `invitation/${token}/${Math.floor(Date.now() / 60_000)}`,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [invitation.email],
        ...invitationEmail(invitation.company_name, `${SITE_URL}/auth?invite=${token}`),
      }),
    });
    if (!sent.ok) {
      console.error(`Resend respondió ${sent.status}: ${await sent.text()}`);
      return res.status(502).json({ error: "resend" });
    }
    return res.status(200).json({ sent: true });
  } catch (error) {
    console.error("No se pudo mandar la invitación:", error);
    return res.status(502).json({ error: "unavailable" });
  }
}
