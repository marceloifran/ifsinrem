import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, AskError, type Permissions, type Turn } from "../../api/_lib/ask";
import { DATASETS, Source } from "../../api/_lib/data";
import { inventedNumbers, looksLike, matchesText } from "../../api/_lib/text";
import { runQuery, type Query } from "../../api/_lib/query";
import handler, { permissionsFor } from "../../api/preguntar";

/* eslint-disable @typescript-eslint/no-explicit-any */
const id = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;
const [ANA, JUAN, JUANA, LUIS, BAJA] = [1, 2, 3, 4, 5].map(id);
const [GUANTE, BOTIN, CASCO, CINTA] = [11, 12, 13, 14].map(id);
const [CENTRAL, GUEMES] = [21, 22].map(id);
const USER = id(31);

const db: Record<string, any[]> = {
  employees: [
    { id: ANA, name: "Ana Gómez", job_title: "Soldadora", status: "activo", created_at: "2026-01-05T12:00:00Z", dni_cuil: "27-30111222-4" },
    { id: JUAN, name: "Juan Pérez", job_title: "Soldador", status: "activo", created_at: "2026-01-05T12:00:00Z" },
    { id: JUANA, name: "Juana Pérez", job_title: "Pintor", status: "activo", created_at: "2026-03-05T12:00:00Z" },
    { id: LUIS, name: "Luis Ñandú", job_title: "Pintor", status: "activo", created_at: "2026-12-05T12:00:00Z" },
    { id: BAJA, name: "Mario Vega", job_title: "Pintor", status: "inactivo", created_at: "2026-01-05T12:00:00Z" },
  ],
  inventory_items: [
    { id: GUANTE, name: "Guante de nitrilo", type: "epp", category: "manos", unit: "par", min_global_stock: 0, metadata: { brand: "3M" }, status: "activo" },
    { id: BOTIN, name: "Botín de seguridad", type: "epp", category: "pies", unit: "par", min_global_stock: 0, metadata: null, status: "activo" },
    { id: CASCO, name: "Casco blanco", type: "epp", category: "cabeza", unit: "unidad", min_global_stock: 0, metadata: {}, status: "activo" },
    { id: CINTA, name: "Cinta aisladora", type: "consumible", category: null, unit: "unidad", min_global_stock: 0, metadata: {}, status: "activo" },
  ],
  locations: [
    { id: CENTRAL, name: "Depósito Central", type: "deposito", is_default: true, status: "activo" },
    { id: GUEMES, name: "Planta Güemes", type: "planta", is_default: false, status: "activo" },
  ],
  location_stock: [
    { id: id(41), location_id: CENTRAL, item_id: GUANTE, quantity: 100, min_stock: 20 },
    { id: id(42), location_id: GUEMES, item_id: GUANTE, quantity: 4, min_stock: 30 },
    { id: id(43), location_id: GUEMES, item_id: CASCO, quantity: 0, min_stock: 10 },
    { id: id(44), location_id: CENTRAL, item_id: BOTIN, quantity: 3, min_stock: 0 },
  ],
  epp_deliveries: [
    { id: id(51), employee_id: ANA, epp_item_id: BOTIN, quantity: 1, delivery_date: "2026-11-10", status: "firmado", signed_at: "2026-11-11T01:30:00Z", supervisor_id: USER, worker_observations: "Me quedan chicos" },
    { id: id(52), employee_id: JUAN, epp_item_id: BOTIN, quantity: 1, delivery_date: "2026-03-01", status: "firmado", signed_at: "2026-03-01T15:00:00Z", supervisor_id: USER },
    { id: id(53), employee_id: JUAN, epp_item_id: GUANTE, quantity: 3, delivery_date: "2026-12-02", status: "pendiente", supervisor_id: USER },
    { id: id(54), employee_id: JUANA, epp_item_id: GUANTE, quantity: 2, delivery_date: "2026-12-20", status: "firmado", signed_at: "2026-12-20T15:00:00Z", supervisor_id: USER },
    { id: id(55), employee_id: JUANA, epp_item_id: GUANTE, quantity: 2, delivery_date: "2026-11-20", status: "firmado", signed_at: "2026-11-20T15:00:00Z", supervisor_id: USER },
  ],
  transfers: [
    { id: id(61), tracking_code: "TRF-A", status: "recibida_con_diferencias", origin_location_id: CENTRAL, destination_location_id: GUEMES, dispatched_at: "2026-12-01T12:00:00Z", received_at: "2026-12-04T12:00:00Z", created_at: "2026-12-01T12:00:00Z",
      transfer_items: [{ item_id: GUANTE, dispatched_qty: 50, received_qty: 46 }, { item_id: CASCO, dispatched_qty: 10, received_qty: 10 }],
      transfer_exceptions: [{ item_id: GUANTE, exception_type: "faltante", declared_qty: 50, actual_qty: 46, difference: -4, resolved: false, created_at: "2026-12-04T12:00:00Z" }] },
    { id: id(62), tracking_code: "TRF-B", status: "en_transito", origin_location_id: CENTRAL, destination_location_id: GUEMES, dispatched_at: "2026-12-30T12:00:00Z", received_at: null, created_at: "2026-12-30T12:00:00Z",
      transfer_items: [{ item_id: CASCO, dispatched_qty: 5, received_qty: null }], transfer_exceptions: [] },
  ],
  movements_log: [],
  profiles: [{ id: USER, name: "Sofía Ruiz", company_id: id(99) }],
  companies: [{ role_permissions: null }],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const supabase = vi.fn(async (url: string) => {
  const { pathname, searchParams } = new URL(url);
  if (pathname === "/auth/v1/user") return json({ id: USER });
  if (pathname.endsWith("/rpc/caller_role")) return json("admin");
  const rows = db[pathname.split("/").pop()!] ?? [];
  const offset = Number(searchParams.get("offset") ?? 0);
  return json(rows.slice(offset, offset + 1000));
});

beforeEach(() => { supabase.mockClear(); vi.stubGlobal("fetch", supabase); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const source = () => new Source("https://x.co", "k", "t", id(99), "America/Argentina/Buenos_Aires", "2027-01-01");
const admin = permissionsFor("admin", null);
const query = (partial: Partial<Query>): Query =>
  ({ datos: "entregas", filtros: [], cruces: [], agrupar_por: [], calcular: [], filtros_resultado: [], columnas: [], ordenar: [], limite: 0, ...partial });
const f = (campo: string, op: string, ...valores: string[]) => ({ campo, op, valores });
const run = async (partial: Partial<Query>, permissions = admin) => {
  const result = await runQuery(query(partial), source(), permissions.datasets);
  return { ...result, table: result.rows.map((row) => result.columns.map((c) => row.values[c])) };
};

describe("preguntas libres, resueltas combinando la consulta", () => {
  it("¿quién no recibió botines en los últimos seis meses?", async () => {
    const r = await run({ datos: "operarios", filtros: [f("estado", "igual", "activo")], columnas: ["operario"],
      cruces: [{ modo: "no_esta", datos: "entregas", campo: "operario", campo_cruce: "operario", filtros: [f("elemento", "contiene", "botines"), f("fecha", "mayor_igual", "2026-07-01")] }] });
    expect(r.table.flat()).toEqual(["Juan Pérez", "Juana Pérez", "Luis Ñandú"]);
  });
  it("¿quién fue el que más guantes se llevó?", async () => {
    const r = await run({ filtros: [f("elemento", "contiene", "guante")], agrupar_por: ["operario"], calcular: [{ funcion: "sumar", campo: "cantidad", nombre: "pares" }], ordenar: [{ campo: "pares", direccion: "descendente" }], limite: 1 });
    expect(r.table).toEqual([["Juana Pérez", 4]]);
    expect(r.total).toBe(2);
  });
  it("¿en qué mes entregamos más?", async () => {
    const r = await run({ agrupar_por: ["mes"], calcular: [{ funcion: "sumar", campo: "cantidad", nombre: "unidades" }], ordenar: [{ campo: "unidades", direccion: "descendente" }] });
    expect(r.table).toEqual([["2026-12", 5], ["2026-11", 3], ["2026-03", 1]]);
  });
  it("¿hay alguien que nunca recibió nada?", async () => {
    const r = await run({ datos: "operarios", filtros: [f("estado", "igual", "activo"), f("ultima_entrega", "vacio")], columnas: ["operario", "puesto"] });
    expect(r.table).toEqual([["Luis Ñandú", "Pintor"]]);
  });
  it("¿cuántos pintores y cuántos soldadores tenemos?", async () => {
    const r = await run({ datos: "operarios", filtros: [f("estado", "igual", "activo")], agrupar_por: ["puesto"], calcular: [{ funcion: "contar", campo: "", nombre: "operarios" }], ordenar: [{ campo: "puesto", direccion: "ascendente" }] });
    expect(r.table).toEqual([["Pintor", 2], ["Soldador", 1], ["Soldadora", 1]]);
  });
  it("¿qué hay que mandar a Güemes?", async () => {
    const r = await run({ datos: "stock", filtros: [f("sede", "contiene", "guemes"), f("faltan", "mayor_igual", "1")], columnas: ["elemento", "cantidad", "faltan"], ordenar: [{ campo: "faltan", direccion: "descendente" }] });
    expect(r.table).toEqual([["Guante de nitrilo", 4, 26], ["Casco blanco", 0, 10]]);
  });
  it("¿cuánto tardan en llegar los envíos? ¿y cuál sigue en camino?", async () => {
    const average = await run({ datos: "traslados", filtros: [f("recibido", "no_vacio")], calcular: [{ funcion: "promedio", campo: "dias_de_viaje", nombre: "dias" }] });
    expect(average.table).toEqual([[3]]);
    const moving = await run({ datos: "traslados", filtros: [f("estado", "igual", "en camino")], columnas: ["codigo", "dias_de_viaje"] });
    expect(moving.table).toEqual([["TRF-B", 2]]);
  });
  it("¿qué faltó en los envíos?", async () => {
    const r = await run({ datos: "diferencias", columnas: ["codigo", "elemento", "enviadas", "llegaron"] });
    expect(r.table).toEqual([["TRF-A", "Guante de nitrilo", 50, 46]]);
  });
  it("¿quiénes recibieron guantes más de una vez?", async () => {
    const r = await run({ filtros: [f("elemento", "contiene", "guantes")], agrupar_por: ["operario"], calcular: [{ funcion: "contar", campo: "", nombre: "veces" }], filtros_resultado: [f("veces", "mayor_igual", "2")] });
    expect(r.table).toEqual([["Juana Pérez", 2]]);
  });
  it("¿qué EPP tengo sin mover, que nadie recibió?", async () => {
    const r = await run({ datos: "catalogo", filtros: [f("tipo", "igual", "epp")], columnas: ["elemento"], cruces: [{ modo: "no_esta", datos: "entregas", campo: "elemento", campo_cruce: "elemento", filtros: [] }] });
    expect(r.table.flat()).toEqual(["Casco blanco"]);
  });
  it("usa el día local: una firma de las 22:30 no pasa al día siguiente", async () => {
    const r = await run({ filtros: [f("elemento", "contiene", "botin"), f("operario", "igual", "ana")], columnas: ["firmada_el"] });
    expect(r.table).toEqual([["2026-11-10"]]);
  });
  it("sin filas, contar da 0", async () => {
    expect((await run({ datos: "movimientos", calcular: [{ funcion: "contar", campo: "", nombre: "total" }] })).table).toEqual([[0]]);
  });
  it("no mezcla a dos personas con el mismo nombre", async () => {
    db.employees.push({ id: id(6), name: "Juan Pérez", job_title: "Pintor", status: "activo", created_at: "2026-01-05T12:00:00Z" });
    db.epp_deliveries.push({ id: id(56), employee_id: id(6), epp_item_id: CASCO, quantity: 1, delivery_date: "2026-12-21", status: "firmado" });
    try {
      const r = await run({ filtros: [f("operario", "contiene", "juan perez")], agrupar_por: ["operario"], calcular: [{ funcion: "contar", campo: "", nombre: "entregas" }] });
      expect(r.table).toEqual([["Juan Pérez", 2], ["Juan Pérez", 1]]);
    } finally { db.employees.pop(); db.epp_deliveries.pop(); }
  });
});

describe("consultas mal armadas y permisos", () => {
  it("explica el error en vez de devolver cualquier cosa", async () => {
    await expect(run({ filtros: [f("talle", "igual", "42")] })).rejects.toThrow(/No existe el campo "talle"/);
    await expect(run({ filtros: [f("fecha", "mayor_igual", "ayer")] })).rejects.toThrow(/AAAA-MM-DD/);
    await expect(run({ calcular: [{ funcion: "sumar", campo: "elemento", nombre: "x" }] })).rejects.toThrow(/no es un número/);
    await expect(run({ datos: "constructor" })).rejects.toThrow(/No existe/);
  });
  it("respeta los permisos del rol, también en los cruces", async () => {
    const limited = permissionsFor("operativo", { operativo: { view_inventario: false } });
    expect([...limited.datasets].sort()).toEqual(["diferencias", "entregas", "operarios", "traslado_items", "traslados"]);
    expect(limited.manageStock || limited.manageTransfers).toBe(false);
    await expect(run({ datos: "stock" }, limited)).rejects.toThrow(/no puede ver/);
    await expect(run({ cruces: [{ modo: "esta", datos: "stock", campo: "elemento", campo_cruce: "elemento", filtros: [] }] }, limited)).rejects.toThrow(/no puede ver/);
    expect(permissionsFor(null, null).datasets.size).toBe(0);
  });
  it("ningún conjunto ofrece DNI, teléfono ni firmas", () => {
    const fields = Object.values(DATASETS).flatMap((d) => Object.keys(d.fields));
    expect(fields.filter((name) => /dni|cuil|telefono|firma$|signature|hash|geo|ip/.test(name) && name !== "tipo" && name !== "principal")).toEqual([]);
  });
});

describe("texto", () => {
  it("encuentra con plural, sin acento y con errores de tipeo", () => {
    expect(matchesText("Botín de seguridad", "botines")).toBe(true);
    expect(matchesText("Guante de nitrilo", "los guantes de nitrilo")).toBe(true);
    expect(matchesText("Casco blanco", "guantes")).toBe(false);
    expect(matchesText("Casco blanco", "de")).toBe(false);
    expect(looksLike("Juan Gutiérrez", "gutieres")).toBe(true);
  });
  it("detecta números que no salieron de los datos", () => {
    expect(inventedNumbers("12 de 40 operarios", '{"a":12,"b":40}')).toEqual([]);
    expect(inventedNumbers("Un 33% más, 1.250 unidades", '{"a":33.33,"b":1250}')).toEqual([]);
    expect(inventedNumbers("Desde el 15/07/2026, 6 meses", '"2026-07-15" seis meses')).toEqual([]);
    expect(inventedNumbers("[op:12345678] recibió 7", '{"a":8}')).toEqual([7]);
  });
});

// La IA se reemplaza por un guion: se prueba todo lo que la rodea, no su criterio.
type Step = { name: string; input: any }[] | { stop: string };
function script(...steps: Step[]) {
  const sent: any[] = [];
  const create = vi.fn(async (params: any) => {
    sent.push(structuredClone(params.messages));
    const step = steps[sent.length - 1];
    if (!step) throw new Error("La conversación siguió más de lo previsto");
    if (!Array.isArray(step)) return { stop_reason: step.stop, content: [] };
    return { stop_reason: "tool_use", content: step.map((call, i) => ({ type: "tool_use", id: `t${sent.length}-${i}`, ...call })) };
  });
  return { client: { beta: { messages: { create } } } as any, sent, create };
}
const search = (partial: Partial<Query>) => ({ name: "consultar", input: query(partial) });
const reply = (partial: object) => ({ name: "responder", input: { tipo: "respuesta", titulo: "", detalle: "", tablas: [], opciones: [], siguientes: [], falta: "", acciones: [], ...partial } });
const action = (partial: object) => ({ tipo: "entregar", operario: "", elemento: "", cantidad: 0, origen: "", destino: "", pantalla: "", ...partial });
const go = (client: any, question: string, permissions: Permissions = admin, history: Turn[] = []) => ask(client, source(), permissions, question, history, "es");
const lastResult = (sent: any[]) => sent.at(-1).at(-1).content[0];

describe("conversación", () => {
  it("los nombres no salen hacia la IA y aparecen en la respuesta", async () => {
    const top = search({ agrupar_por: ["operario"], calcular: [{ funcion: "sumar", campo: "cantidad", nombre: "unidades" }], ordenar: [{ campo: "unidades", direccion: "descendente" }] });
    const notes = search({ filtros: [f("observaciones", "no_vacio")], columnas: ["operario", "observaciones", "entregado_por"] });
    const { client, sent } = script([top, notes], [reply({ titulo: "[op:00000002] recibió 4 unidades", tablas: ["c1", "c2"] })]);
    const answer = await go(client, "¿quién recibió más cosas?");
    const outgoing = JSON.stringify(sent);
    for (const secret of ["Juan", "Pérez", "Ana G", "Sofía", "27-30111222", "chicos"]) expect(outgoing).not.toContain(secret);
    expect(answer.titulo).toBe("Juan Pérez recibió 4 unidades");
    expect(answer.tablas[0].filas[0].celdas).toEqual(["Juan Pérez", 4]);
    expect(answer.tablas[1].filas[0].celdas).toEqual(["Ana Gómez", "Me quedan chicos", "Sofía Ruiz"]);
    expect(answer.memoria).not.toContain("Juan");
  });

  it("devuelve el número inventado para que lo corrija", async () => {
    const { client, sent } = script(
      [search({ datos: "operarios", filtros: [f("estado", "igual", "activo")] })],
      [reply({ titulo: "Hay 9 operarios activos", tablas: ["c1"] })],
      [reply({ titulo: "Hay 4 operarios activos", tablas: ["c1"] })],
    );
    expect((await go(client, "¿cuántos somos?")).titulo).toBe("Hay 4 operarios activos");
    expect(lastResult(sent)).toMatchObject({ is_error: true, content: expect.stringContaining("9") });
  });

  it("no contesta si insiste con números que no existen", async () => {
    const wrong = [reply({ titulo: "Hay 777" })];
    await expect(go(script(wrong, wrong, wrong).client, "¿cuántos?")).rejects.toThrow(AskError);
  });

  it("los cálculos solo aceptan números consultados", async () => {
    const sum = (a: number, b: number) => [{ name: "calcular_numero", input: { operacion: "porcentaje", a, b } }];
    const { client, sent } = script([search({ datos: "operarios" })], sum(777, 5), sum(4, 5), [reply({ titulo: "El 80%" })]);
    expect((await go(client, "x")).titulo).toBe("El 80%");
    expect(sent[2].at(-1).content[0].is_error).toBe(true);
    expect(sent[3].at(-1).content[0].content).toBe('{"resultado":80}');
  });

  it("avisa cuántas personas coinciden con un nombre y ofrece parecidos", async () => {
    const { client, sent } = script([search({ filtros: [f("operario", "contiene", "Perez")] }), search({ filtros: [f("operario", "contiene", "Nandi")] })],
      [reply({ tipo: "aclaracion", titulo: "¿Cuál de los dos?", opciones: ["[op:00000002], Soldador", "[op:00000003], Pintor"] })]);
    const answer = await go(client, "¿qué recibió Perez?");
    const [first, second] = sent[1].at(-1).content.map((r: any) => JSON.parse(r.content).busquedas);
    expect(first["operario: Perez"].coinciden).toBe(2);
    expect(second["operario: Nandi"]).toMatchObject({ coinciden: 0, parecidos: [expect.stringContaining("[op:00000004]")] });
    expect(answer.opciones).toEqual(["Juan Pérez, Soldador", "Juana Pérez, Pintor"]);
  });

  it("la pregunta siguiente lleva la consulta anterior", async () => {
    const first = script([search({ datos: "operarios" })], [reply({ titulo: "Hay 5", tablas: ["c1"] })]);
    const { memoria } = await go(first.client, "¿cuántos hay?");
    const second = script([reply({ titulo: "Eran 5" })]);
    await go(second.client, "¿y de esos?", admin, [{ pregunta: "¿cuántos hay?", memoria }]);
    expect(second.sent[0].map((m: any) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(second.sent[0][0].content).toContain("2027-01-01");
    expect(second.sent[0][1].content).toContain('"datos":"operarios"');
  });

  it("explica de dónde salió con la consulta real", async () => {
    const { client } = script([search({ datos: "operarios", filtros: [f("estado", "igual", "activo")], cruces: [{ modo: "no_esta", datos: "entregas", campo: "operario", campo_cruce: "operario", filtros: [f("fecha", "mayor_igual", "2026-07-01")] }] })],
      [reply({ titulo: "Uno solo", tablas: ["c1"] })]);
    expect((await go(client, "x")).tablas[0].origen).toBe("Operarios: estado es activo, que no figuran en Entregas de EPP (fecha desde 01/07/2026).");
  });

  it("descarta una salida que no respetó el formato y corta ante un rechazo", async () => {
    const { client } = script({ stop: "schema_enforcement_failed" }, [reply({ titulo: "Listo" })]);
    expect((await go(client, "x")).titulo).toBe("Listo");
    await expect(go(script({ stop: "refusal" }).client, "x")).rejects.toMatchObject({ code: "refused" });
    await expect(go(script({ stop: "max_tokens" }).client, "x")).rejects.toMatchObject({ code: "no_answer" });
  });
});

describe("acciones", () => {
  const propose = (...actions: object[]) => [reply({ tipo: "accion", titulo: "Preparado", acciones: actions })];

  it("prepara la entrega con los identificadores y no escribe nada", async () => {
    const answer = await go(script(propose(action({ operario: "Ana", elemento: "Guante de nitrilo", cantidad: 2 }))).client, "entregale 2 guantes a Ana");
    expect(answer.acciones).toEqual([{ tipo: "entregar", operarioId: ANA, operario: "Ana Gómez", elementoId: GUANTE, elemento: "Guante de nitrilo", cantidad: 2, stock: 104 }]);
    expect(supabase.mock.calls.every((call: any[]) => !call[1]?.method)).toBe(true);
  });

  it.each([
    ["dos Pérez", action({ operario: "Perez", elemento: "casco", cantidad: 1 }), /coincide con 2.*Preguntá cuál/],
    ["sin cantidad", action({ operario: "Ana", elemento: "casco" }), /Falta la cantidad/],
    ["un trabajador dado de baja", action({ operario: "Mario Vega", elemento: "casco", cantidad: 1 }), /No encontré el operario/],
    ["algo que no es EPP", action({ operario: "Ana", elemento: "cinta aisladora", cantidad: 1 }), /No encontré el elemento/],
    ["más de lo que hay en origen", action({ tipo: "trasladar", elemento: "botin", cantidad: 9, origen: "Central", destino: "Güemes" }), /hay 3/],
  ])("no propone: %s", async (_, wrong, message) => {
    const { client, sent } = script(propose(wrong), [reply({ tipo: "aclaracion", titulo: "¿Cuál?" })]);
    await go(client, "x");
    expect(lastResult(sent).is_error).toBe(true);
    expect(lastResult(sent).content).toMatch(message);
  });

  it("no propone mover stock si el rol no puede", async () => {
    const { client, sent } = script(propose(action({ tipo: "ingresar", elemento: "casco", cantidad: 5 })), [reply({ titulo: "No podés" })]);
    await go(client, "x", permissionsFor("operativo", null));
    expect(lastResult(sent).content).toMatch(/no puede cambiar el stock/);
  });
});

describe("función de Vercel", () => {
  const call = async (req: object) => {
    const res = { code: 0, body: null as any, status(code: number) { this.code = code; return this; }, json(body: unknown) { this.body = body; return this; } };
    await handler({ method: "POST", headers: { authorization: "Bearer t" }, ...req }, res);
    return res;
  };
  it("rechaza sin sesión, sin pregunta y sin clave", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await call({ headers: {}, body: { pregunta: "x" } })).code).toBe(401);
    expect((await call({ body: { pregunta: " " } })).code).toBe(400);
    expect((await call({ body: { pregunta: "x".repeat(501) } })).code).toBe(400);
    expect((await call({ body: { pregunta: "hola" } })).body).toEqual({ error: "not_configured" });
  });
  it("una sesión vencida no llega a la IA", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    const fetchMock = vi.fn().mockResolvedValue(json({}, 401));
    vi.stubGlobal("fetch", fetchMock);
    expect((await call({ body: { pregunta: "hola" } })).code).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
