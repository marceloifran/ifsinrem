// La conversación con la IA: ella elige qué consultar, acá se ejecuta y se arma la respuesta.
import type Anthropic from "@anthropic-ai/sdk";
import type { Cell, Source } from "./data.js";
import { PATHS, SYSTEM, TOOLS } from "./prompt.js";
import { describe, forModel, lookups, QueryError, refOf, runQuery, type Query, type Result } from "./query.js";
import { inventedNumbers, matchesText, plain } from "./text.js";

export type Lang = "es" | "en";
export interface Turn { pregunta: string; memoria: string }
export interface Permissions { datasets: Set<string>; manageStock: boolean; manageTransfers: boolean }

export interface Table {
  columnas: { clave: string; titulo: string; tipo: string }[];
  filas: { celdas: Cell[]; enlace?: string }[];
  total: number;
  origen: string;
  ruta: string;
  seccion: string;
}
export type Action =
  | { tipo: "entregar"; operarioId: string; operario: string; elementoId: string; elemento: string; cantidad: number; stock: number }
  | { tipo: "ingresar"; elementoId: string; elemento: string; cantidad: number; stock: number }
  | { tipo: "trasladar"; elementoId: string; elemento: string; cantidad: number; stock: number; origenId: string; origen: string; destinoId: string; destino: string }
  | { tipo: "abrir"; ruta: string; pantalla: string };
export interface Answer {
  tipo: string; titulo: string; detalle: string; tablas: Table[]; opciones: string[]; siguientes: string[]; falta: string;
  acciones: Action[]; memoria: string;
}

interface Reply {
  tipo: string; titulo: string; detalle: string; tablas: string[]; opciones: string[]; siguientes: string[]; falta: string;
  acciones: { tipo: string; operario: string; elemento: string; cantidad: number; origen: string; destino: string; pantalla: string }[];
}

/** El aviso repite los números inventados, así que no puede contar como dato visto. */
class InventedError extends QueryError {
  constructor(numbers: number[]) {
    super(`Estos números no salen de ninguna consulta ni cálculo: ${numbers.join(", ")}. Consultalos, calculalos con calcular_numero o sacalos.`);
  }
}

const MAX_STEPS = 10;
const MAX_TABLE_ROWS = 300;

/** Falla esperable, con un código que la pantalla sabe explicar. */
export class AskError extends Error {
  constructor(readonly code: "refused" | "no_answer") { super(code); }
}

async function context(source: Source, permissions: Permissions): Promise<string> {
  const can = (name: string) => permissions.datasets.has(name);
  const [items, locations, employees] = await Promise.all([
    can("catalogo") || can("entregas") ? source.items() : [],
    can("stock") || can("traslados") || can("sedes") ? source.locations() : [],
    can("operarios") ? source.employees() : [],
  ]);
  const jobs = new Map<string, number>();
  employees.filter((e) => e.status === "activo").forEach((e) => jobs.set(e.job_title || "sin puesto", (jobs.get(e.job_title || "sin puesto") ?? 0) + 1));
  const weekday = new Intl.DateTimeFormat("es-AR", { weekday: "long", timeZone: "UTC" }).format(new Date(source.today));
  return JSON.stringify({
    hoy: `${source.today}, ${weekday}`,
    datos_que_puede_ver: [...permissions.datasets],
    elementos: items.filter((i) => i.status !== "inactivo").slice(0, 300).map((i) => [i.name, i.category || "", i.unit || ""].join(" | ")),
    sedes: locations.filter((l) => l.status !== "inactivo").map((l) => `${l.name} (${l.type})${l.is_default ? ", principal" : ""}`),
    operarios_activos: employees.filter((e) => e.status === "activo").length,
    puestos: [...jobs].sort((a, b) => b[1] - a[1]).slice(0, 80).map(([name, count]) => `${name}: ${count}`),
  });
}

/** seen: lo que ya se consultó. Una cuenta con números de la nada daría un resultado de la nada. */
function calculate({ operacion, a, b }: { operacion: string; a: number; b: number }, seen: string): number {
  const unknown = [a, b].filter((n) => !(Number.isInteger(n) && (Math.abs(n) <= 12 || [30, 100, 365].includes(n))) && inventedNumbers(String(Math.abs(n)), seen).length);
  if (unknown.length) throw new InventedError(unknown);
  if (b === 0 && ["dividir", "porcentaje", "variacion"].includes(operacion)) throw new QueryError("No se puede dividir por cero.");
  const value = operacion === "sumar" ? a + b : operacion === "restar" ? a - b : operacion === "multiplicar" ? a * b
    : operacion === "dividir" ? a / b : operacion === "porcentaje" ? (a / b) * 100 : ((a - b) / b) * 100;
  return Math.round(value * 100) / 100;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function only(list: any[], search: string, what: string, show: (row: any) => string) {
  const exact = list.filter((row) => plain(row.name) === plain(search) || search.includes(`:${row.id.slice(0, 8)}`));
  const hits = exact.length ? exact : list.filter((row) => matchesText(row.name, search, what === "el operario"));
  if (hits.length === 1) return hits[0];
  if (!search.trim()) throw new QueryError(`Falta ${what}: pedilo con una aclaracion.`);
  throw new QueryError(hits.length
    ? `"${search}" coincide con ${hits.length}: ${hits.slice(0, 8).map(show).join("; ")}. Preguntá cuál.`
    : `No encontré ${what} "${search}". Buscalo con consultar o preguntá.`);
}

async function prepare(action: Reply["acciones"][number], source: Source, permissions: Permissions): Promise<Action> {
  if (action.tipo === "abrir") {
    if (!PATHS[action.pantalla]) throw new QueryError("La acción abrir necesita una pantalla.");
    return { tipo: "abrir", ruta: PATHS[action.pantalla], pantalla: action.pantalla };
  }
  if (action.tipo === "ingresar" && !permissions.manageStock) throw new QueryError("El rol de esta persona no puede cambiar el stock. Decíselo sin proponer la acción.");
  if (action.tipo === "trasladar" && !permissions.manageTransfers) throw new QueryError("El rol de esta persona no puede crear transferencias. Decíselo sin proponer la acción.");
  if (!(action.cantidad > 0)) throw new QueryError("Falta la cantidad: pedila con una aclaracion.");
  const [items, stock, locations] = await Promise.all([source.items(), source.stock(), source.locations()]);
  const name = (row: any) => row.name;
  const usable = items.filter((i) => i.status !== "inactivo" && (action.tipo !== "entregar" || i.type === "epp"));
  const item = only(usable, action.elemento, "el elemento", name);
  const units = (locationId?: string) => stock.filter((s) => s.item_id === item.id && (!locationId || s.location_id === locationId)).reduce((total, s) => total + s.quantity, 0);
  const base = { elementoId: item.id, elemento: item.name, cantidad: action.cantidad };

  if (action.tipo === "ingresar") return { tipo: "ingresar", ...base, stock: units() };
  if (action.tipo === "entregar") {
    const employees = (await source.employees()).filter((e) => e.status === "activo");
    const employee = only(employees, action.operario, "el operario", (e) => `${refOf("operario", e.id)} ${e.job_title || "sin puesto"}`);
    return { tipo: "entregar", ...base, operarioId: employee.id, operario: employee.name, stock: units() };
  }
  const active = locations.filter((l) => l.status !== "inactivo");
  const from = only(active, action.origen, "la sede de origen", name);
  const to = only(active, action.destino, "la sede de destino", name);
  if (from.id === to.id) throw new QueryError("El origen y el destino son la misma sede.");
  const available = units(from.id);
  if (available < action.cantidad) throw new QueryError(`En ${from.name} hay ${available} de ${item.name}: no alcanza para mandar ${action.cantidad}. Decíselo.`);
  return { tipo: "trasladar", ...base, stock: available, origenId: from.id, origen: from.name, destinoId: to.id, destino: to.name };
}

/** Cambia cada referencia por el nombre. Recién acá aparecen los nombres, fuera de la IA. */
async function namer(source: Source) {
  const [employees, users] = await Promise.all([source.employees(), source.users()]);
  const people = new Map<string, string>([
    ...employees.map((e): [string, string] => [refOf("operario", e.id), e.name]),
    ...users.map((u): [string, string] => [refOf("responsable", u.id), u.name]),
  ]);
  return (text: string, lang: Lang) => text.replace(/\[?\b(op|us):([0-9a-f]{8})\]?/g, (_, kind, id) =>
    people.get(`[${kind}:${id}]`) ?? (lang === "en" ? "someone no longer listed" : "alguien que ya no figura"));
}

function toTable(result: Result, lang: Lang, withNames: (text: string, lang: Lang) => string): Table {
  return {
    columnas: result.columns.map((name) => ({ clave: name, titulo: result.fields[name][lang], tipo: result.fields[name].kind })),
    filas: result.rows.slice(0, MAX_TABLE_ROWS).map((row) => ({ celdas: result.columns.map((name) => row.values[name] ?? null), ...(row.link ? { enlace: row.link } : {}) })),
    total: result.rows.length,
    origen: withNames(describe(result, lang), lang),
    ruta: result.dataset.path,
    seccion: result.dataset[lang],
  };
}

export async function ask(
  client: Anthropic, source: Source, permissions: Permissions, question: string, history: Turn[], lang: Lang,
): Promise<Answer> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  const intro = `<contexto>${await context(source, permissions)}</contexto>\n\n`;
  history.forEach((turn) => messages.push({ role: "user", content: turn.pregunta }, { role: "assistant", content: turn.memoria }));
  messages.push({ role: "user", content: question });
  messages[0].content = intro + messages[0].content;

  let seen = messages.map((m) => m.content).join("\n");
  const results = new Map<string, Result>();
  let corrections = 0;

  for (let step = 0; step < MAX_STEPS; step++) {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 16000,
      output_config: { effort: "medium" },
      // Si un filtro de seguridad frena una pregunta, la contesta otro modelo en el mismo pedido
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      cache_control: { type: "ephemeral" },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages,
    });
    if (response.stop_reason === "refusal") throw new AskError("refused");
    if (response.stop_reason === "schema_enforcement_failed") continue; // se descarta y se pide de nuevo
    if (response.stop_reason === "end_turn") {
      messages.push({ role: "assistant", content: response.content }, { role: "user", content: "Mostrá la respuesta con la herramienta responder." });
      continue;
    }
    if (response.stop_reason !== "tool_use") throw new AskError("no_answer");

    messages.push({ role: "assistant", content: response.content });
    const calls = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use");
    let answer: Answer | undefined;
    const outputs = await Promise.all(calls.map(async (call): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
      const reply = (content: unknown, isError = false): Anthropic.Beta.BetaToolResultBlockParam =>
        ({ type: "tool_result", tool_use_id: call.id, content: typeof content === "string" ? content : JSON.stringify(content), ...(isError ? { is_error: true } : {}) });
      try {
        if (call.name === "calcular_numero") return reply({ resultado: calculate(call.input as Parameters<typeof calculate>[0], seen) });
        if (call.name === "consultar") {
          const query = call.input as Query;
          const id = `c${results.size + 1}`;
          // Se reserva el identificador antes de esperar: puede haber varias consultas a la vez
          results.set(id, undefined as unknown as Result);
          try {
            const result = await runQuery(query, source, permissions.datasets);
            results.set(id, result);
            return reply({ consulta: id, ...forModel(result), busquedas: await lookups(query, source, permissions.datasets) });
          } catch (error) {
            results.delete(id);
            throw error;
          }
        }
        if (calls.length > 1) throw new QueryError("Usá responder sola, después de ver los resultados.");
        answer = await finish(call.input as Reply);
        return reply("ok");
      } catch (error) {
        if (error instanceof QueryError) {
          if (!(error instanceof InventedError)) seen += `\n${error.message}`;
          return reply(error.message, true);
        }
        throw error;
      }
    }));
    if (answer) return answer;
    seen += outputs.filter((output) => !output.is_error).map((output) => output.content).join("\n");
    messages.push({ role: "user", content: outputs });
  }
  throw new AskError("no_answer");

  async function finish(reply: Reply): Promise<Answer> {
    const chosen = [...new Set(reply.tablas)].map((id) => {
      const result = results.get(id);
      if (!result) throw new QueryError(`No existe la consulta ${id}.`);
      return result;
    }).slice(0, 2);
    const invented = inventedNumbers(`${reply.titulo} ${reply.detalle}`, `${seen} ${JSON.stringify(reply.acciones)}`);
    if (invented.length) {
      if (++corrections > 2) throw new AskError("no_answer");
      throw new InventedError(invented);
    }
    const actions: Action[] = [];
    for (const action of reply.acciones.slice(0, 5)) actions.push(await prepare(action, source, permissions));
    const withNames = await namer(source);
    const named = (text: string) => withNames(text, lang);
    return {
      tipo: reply.tipo,
      titulo: named(reply.titulo),
      detalle: named(reply.detalle),
      tablas: chosen.map((result) => toTable(result, lang, withNames)),
      opciones: reply.opciones.slice(0, 8).map(named),
      siguientes: reply.siguientes.slice(0, 3).map(named),
      falta: reply.falta,
      acciones: actions,
      // Vuelve con la próxima pregunta para entender "¿y de esos cuántos…?". Va con referencias, sin nombres
      memoria: JSON.stringify({
        respuesta: reply.titulo, detalle: reply.detalle, opciones: reply.opciones,
        consultas: chosen.map((result) => ({ ...result.query, filas_en_total: result.total })),
      }).slice(0, 6000),
    };
  }
}
