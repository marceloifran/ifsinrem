import type { Action, Answer, Turn } from "../../api/_lib/ask";
import { supabase } from "@/integrations/supabase/client";
import { localDate } from "@/lib/localDate";
import { addEPPDelivery, adjustEPPStock } from "@/services/eppService";
import { createAndDispatchTransfer } from "@/services/transferService";

export type { Action, Answer, Table, Turn } from "../../api/_lib/ask";
export type SavableAction = Exclude<Action, { tipo: "abrir" }>;

/** El código dice qué pasó; la pantalla pone el texto. */
export class AskFailure extends Error {
  constructor(readonly code: string) { super(code); }
}

export async function askQuestion(pregunta: string, historial: Turn[], idioma: string): Promise<Answer> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch("/api/preguntar", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify({ pregunta, historial, idioma, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  }).catch(() => { throw new AskFailure("offline"); });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new AskFailure(body?.error ?? (response.status === 504 ? "no_answer" : "unavailable"));
  return body as Answer;
}

/** Guarda una acción confirmada, con las mismas funciones y permisos que el resto de las pantallas. */
export async function saveAction(action: SavableAction, companyId: string, userId: string): Promise<void> {
  if (action.tipo === "entregar") {
    await addEPPDelivery(companyId, {
      employee_id: action.operarioId, epp_item_id: action.elementoId, quantity: action.cantidad,
      delivery_date: localDate(), supervisor_id: userId, status: "pendiente", notes: null,
    });
  } else if (action.tipo === "ingresar") {
    await adjustEPPStock(action.elementoId, action.cantidad, "Ingreso desde Preguntar");
  } else {
    await createAndDispatchTransfer({
      companyId, originLocationId: action.origenId, destinationLocationId: action.destinoId, senderUserId: userId,
      items: [{ itemId: action.elementoId, quantity: action.cantidad }],
    });
  }
}
