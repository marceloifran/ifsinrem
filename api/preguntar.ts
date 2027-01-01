// Función de Vercel: contesta una pregunta escrita con los datos de la empresa.
// Lee con la sesión de quien pregunta, así que la base aplica sus permisos. Nunca escribe:
// las acciones vuelven como propuesta y se guardan desde la pantalla, con confirmación.
// Variable en Vercel: ANTHROPIC_API_KEY (obligatoria).
import Anthropic from "@anthropic-ai/sdk";
import { ask, AskError, type Permissions, type Turn } from "./_lib/ask.js";
import { DATASETS, Source } from "./_lib/data.js";

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://rrxdlswuqwhoeojcksvs.supabase.co";
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";

const MAX_QUESTION = 500;
const MAX_TURNS = 6;

/** Mismos valores por defecto que src/services/permissionService.ts, para cuando la empresa no guardó los suyos. */
export function permissionsFor(role: string | null, saved: Record<string, Record<string, boolean>> | null): Permissions {
  const admin = role === "owner" || role === "admin";
  const supervisor = role === "responsable" || role === "supervisor";
  const can = (permission: string) =>
    admin || (saved?.[role ?? ""]?.[permission] ?? (supervisor ? permission !== "manage_locations" : Boolean(role) && permission.startsWith("view_") && permission !== "view_locations"));
  return {
    datasets: new Set(Object.keys(DATASETS).filter((name) => can(DATASETS[name].permission))),
    manageStock: can("manage_inventario"),
    manageTransfers: can("manage_transfers"),
  };
}

function localToday(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function validZone(zone: unknown): string {
  try {
    if (typeof zone === "string" && zone) return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch { /* zona desconocida */ }
  return "America/Argentina/Buenos_Aires";
}

const isTurn = (turn: unknown): turn is Turn => {
  const { pregunta, memoria } = (turn ?? {}) as Partial<Turn>;
  return typeof pregunta === "string" && typeof memoria === "string" && pregunta.length > 0 && memoria.length > 0 && pregunta.length <= MAX_QUESTION && memoria.length <= 6000;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = /^Bearer (.+)$/.exec(req.headers?.authorization ?? "")?.[1];
  if (!token) return res.status(401).json({ error: "session" });
  const question = typeof req.body?.pregunta === "string" ? req.body.pregunta.trim() : "";
  if (!question || question.length > MAX_QUESTION) return res.status(400).json({ error: "question" });
  const history = Array.isArray(req.body?.historial) ? req.body.historial.filter(isTurn).slice(-MAX_TURNS) : [];
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Falta ANTHROPIC_API_KEY en las variables de entorno de Vercel");
    return res.status(503).json({ error: "not_configured" });
  }

  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const read = async (path: string, init?: RequestInit) => {
    const response = await fetch(`${SUPABASE_URL}${path}`, { headers, ...init });
    if (!response.ok) throw new Error(`${path.split("?")[0]} respondió ${response.status}`);
    return response.json();
  };

  try {
    const session = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
    if (!session.ok) return res.status(401).json({ error: "session" });
    const user = (await session.json()) as { id: string };
    const [profiles, role] = await Promise.all([
      read(`/rest/v1/profiles?id=eq.${user.id}&select=company_id`),
      read("/rest/v1/rpc/caller_role", { method: "POST", body: "{}" }),
    ]);
    const companyId = profiles[0]?.company_id;
    if (!companyId) return res.status(403).json({ error: "company" });
    const companies = await read(`/rest/v1/companies?id=eq.${companyId}&select=role_permissions`);

    const zone = validZone(req.body?.zona);
    const source = new Source(SUPABASE_URL, SUPABASE_KEY, token, companyId, zone, localToday(zone));
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 45_000, maxRetries: 1 });
    const answer = await ask(client, source, permissionsFor(role, companies[0]?.role_permissions ?? null), question, history, req.body?.idioma === "en" ? "en" : "es");

    if (answer.tipo === "sin_dato" && answer.falta) {
      // Queda anotado qué dato falta, sin la pregunta ni nombres. Si no se puede anotar, la respuesta sale igual
      await read("/rest/v1/product_events", {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({ company_id: companyId, event_name: "question_unanswered", properties: { falta: answer.falta.slice(0, 60) } }),
      }).catch(() => undefined);
    }
    return res.status(200).json(answer);
  } catch (error) {
    if (error instanceof AskError) return res.status(422).json({ error: error.code });
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error("La clave ANTHROPIC_API_KEY no sirve o no tiene permiso:", error.message);
      return res.status(503).json({ error: "not_configured" });
    }
    if (error instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "busy" });
    if (error instanceof Anthropic.APIError) console.error(`La IA respondió ${error.status}:`, error.message);
    else console.error("No se pudo contestar la pregunta:", error);
    return res.status(502).json({ error: "unavailable" });
  }
}
