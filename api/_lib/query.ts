// Motor de consultas: filtra, cruza, agrupa y cuenta. Las cuentas se hacen acá, nunca en la IA.
import { DATASETS, type Cell, type Dataset, type Field, type Row, type Source } from "./data.js";
import { looksLike, matchesText, plain } from "./text.js";

export interface Filter { campo: string; op: string; valores: string[] }
export interface Query {
  datos: string;
  filtros: Filter[];
  cruces: { modo: string; datos: string; campo: string; campo_cruce: string; filtros: Filter[] }[];
  agrupar_por: string[];
  calcular: { funcion: string; campo: string; nombre: string }[];
  filtros_resultado: Filter[];
  columnas: string[];
  ordenar: { campo: string; direccion: string }[];
  limite: number;
}
export interface Result {
  query: Query;
  dataset: Dataset;
  fields: Record<string, Field>;
  columns: string[];
  rows: Row[];
  /** Filas antes de aplicar el límite. */
  total: number;
  sums: Record<string, number>;
}

/** Error que la IA puede leer para corregir la consulta. */
export class QueryError extends Error {}

const USERS = new Set(["entregado_por", "enviado_por", "recibido_por", "responsable"]);
export const refOf = (field: string, id: string) => `[${USERS.has(field) ? "us" : "op"}:${id.slice(0, 8)}]`;
const REF = /^\[?(?:op|us):([0-9a-f]{8})\]?$/;

function dataset(name: string, allowed: Set<string>): Dataset {
  const found = Object.prototype.hasOwnProperty.call(DATASETS, name) ? DATASETS[name] : undefined;
  if (!found) throw new QueryError(`No existe "${name}". Hay: ${Object.keys(DATASETS).join(", ")}.`);
  if (!allowed.has(name)) throw new QueryError(`El rol de esta persona no puede ver "${name}". Decíselo y no lo reemplaces por otro dato.`);
  return found;
}

function field(fields: Record<string, Field>, name: string): Field {
  if (!Object.prototype.hasOwnProperty.call(fields, name)) throw new QueryError(`No existe el campo "${name}". Hay: ${Object.keys(fields).join(", ")}.`);
  return fields[name];
}

const isEmpty = (value: Cell | undefined) => value === null || value === undefined || value === "";

function test(filter: Filter, fields: Record<string, Field>): (row: Row) => boolean {
  const { campo, op, valores } = filter;
  const { kind } = field(fields, campo);
  if (op === "vacio") return (row) => isEmpty(row.values[campo]);
  if (op === "no_vacio") return (row) => !isEmpty(row.values[campo]);
  if (!valores.length) throw new QueryError(`El filtro de "${campo}" necesita al menos un valor.`);

  if (op === "mayor_igual" || op === "menor_igual") {
    const sign = op === "mayor_igual" ? 1 : -1;
    const isMonth = campo === "mes";
    if (kind === "texto" && !isMonth) throw new QueryError(`"${campo}" es texto: no se puede comparar con ${op}.`);
    if (kind === "numero") {
      const limit = Number(valores[0]);
      if (Number.isNaN(limit)) throw new QueryError(`"${valores[0]}" no es un número.`);
      return (row) => !isEmpty(row.values[campo]) && (Number(row.values[campo]) - limit) * sign >= 0;
    }
    if (!(isMonth ? /^\d{4}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/).test(valores[0])) throw new QueryError(`"${campo}" se compara con ${isMonth ? "AAAA-MM" : "AAAA-MM-DD"}, no con "${valores[0]}".`);
    return (row) => !isEmpty(row.values[campo]) && String(row.values[campo]).localeCompare(valores[0]) * sign >= 0;
  }

  if (op !== "igual" && op !== "distinto" && op !== "contiene") throw new QueryError(`No existe la operación "${op}".`);
  const matches = (row: Row) => valores.some((wanted) => {
    const value = row.values[campo];
    const ref = wanted.match(REF);
    if (ref) return Boolean(row.ids[campo]?.startsWith(ref[1]));
    if (kind === "numero") return !isEmpty(value) && Number(value) === Number(wanted);
    if (kind === "fecha") return op === "contiene" ? String(value ?? "").startsWith(wanted) : value === wanted;
    // Una persona se busca por parte del nombre: nadie escribe el nombre completo
    const person = fields[campo].hide === "persona";
    return op === "contiene" || person ? matchesText(value, wanted, person) : plain(value) === plain(wanted);
  });
  return op === "distinto" ? (row) => !matches(row) : matches;
}

const applyFilters = (rows: Row[], filters: Filter[], fields: Record<string, Field>) => {
  const tests = filters.map((filter) => test(filter, fields));
  return rows.filter((row) => tests.every((passes) => passes(row)));
};

/** Junta por identificador cuando lo hay; si no, por el texto. */
const keyOf = (row: Row, name: string) => row.ids[name] ?? plain(row.values[name]);

const round = (value: number) => Math.round(value * 100) / 100;

function aggregate(rows: Row[], funcion: string, campo: string): Cell {
  if (funcion === "contar") return rows.length;
  const present = rows.filter((row) => !isEmpty(row.values[campo]));
  if (funcion === "contar_distintos") return new Set(present.map((row) => keyOf(row, campo))).size;
  if (!present.length) return funcion === "sumar" ? 0 : null;
  if (funcion === "minimo" || funcion === "maximo") {
    const sorted = present.map((row) => row.values[campo]).sort(compare);
    return funcion === "minimo" ? sorted[0] : sorted[sorted.length - 1];
  }
  const sum = present.reduce((total, row) => total + Number(row.values[campo]), 0);
  return round(funcion === "promedio" ? sum / present.length : sum);
}

function compare(a: Cell, b: Cell): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "es", { numeric: true });
}

const AGGREGATES = ["contar", "contar_distintos", "sumar", "promedio", "minimo", "maximo"];

export async function runQuery(query: Query, source: Source, allowed: Set<string>): Promise<Result> {
  const data = dataset(query.datos, allowed);
  let fields = data.fields;
  let rows = applyFilters(await data.rows(source), query.filtros, fields);

  for (const cross of query.cruces) {
    const other = dataset(cross.datos, allowed);
    field(fields, cross.campo);
    field(other.fields, cross.campo_cruce);
    const keys = new Set(applyFilters(await other.rows(source), cross.filtros, other.fields).map((row) => keyOf(row, cross.campo_cruce)));
    rows = rows.filter((row) => keys.has(keyOf(row, cross.campo)) === (cross.modo === "esta"));
  }

  let columns = query.columnas;
  if (query.agrupar_por.length || query.calcular.length) {
    const grouped: Record<string, Field> = {};
    query.agrupar_por.forEach((name) => { grouped[name] = field(fields, name); });
    for (const { funcion, campo, nombre } of query.calcular) {
      if (!AGGREGATES.includes(funcion)) throw new QueryError(`No existe la función "${funcion}".`);
      const target = funcion === "contar" ? undefined : field(fields, campo);
      if ((funcion === "sumar" || funcion === "promedio") && target!.kind !== "numero") throw new QueryError(`"${campo}" no es un número: usá contar o contar_distintos.`);
      if (target?.hide && (funcion === "minimo" || funcion === "maximo")) throw new QueryError(`"${campo}" solo se puede contar.`);
      if (!nombre || grouped[nombre]) throw new QueryError(`Cada cálculo necesita un nombre propio, distinto de los campos agrupados ("${nombre}").`);
      const label = nombre.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
      grouped[nombre] = { kind: target && (funcion === "minimo" || funcion === "maximo") ? target.kind : "numero", es: label, en: label };
    }
    const groups = new Map<string, Row[]>();
    for (const row of rows) {
      const key = JSON.stringify(query.agrupar_por.map((name) => keyOf(row, name)));
      const group = groups.get(key);
      if (group) group.push(row); else groups.set(key, [row]);
    }
    if (!query.agrupar_por.length && !groups.size) groups.set("", []);
    rows = [...groups.values()].map((group) => ({
      ids: Object.fromEntries(query.agrupar_por.map((name) => [name, group[0].ids[name] ?? null])),
      values: {
        ...Object.fromEntries(query.agrupar_por.map((name) => [name, group[0].values[name]])),
        ...Object.fromEntries(query.calcular.map(({ funcion, campo, nombre }) => [nombre, aggregate(group, funcion, campo)])),
      },
    }));
    fields = grouped;
    columns = Object.keys(grouped);
  }

  rows = applyFilters(rows, query.filtros_resultado, fields);
  if (!columns.length) columns = Object.keys(fields).filter((name) => !fields[name].hide || fields[name].hide === "persona").slice(0, 6);
  columns = [...new Set(columns)];
  columns.forEach((name) => field(fields, name));

  query.ordenar.forEach(({ campo }) => field(fields, campo));
  rows = [...rows].sort((a, b) => {
    for (const { campo, direccion } of query.ordenar) {
      const [x, y] = [a.values[campo], b.values[campo]];
      if (isEmpty(x) || isEmpty(y)) {
        if (isEmpty(x) !== isEmpty(y)) return isEmpty(x) ? 1 : -1; // lo vacío va al final
        continue;
      }
      const order = compare(x, y);
      if (order) return direccion === "descendente" ? -order : order;
    }
    return 0;
  });

  const noSum = new Set(query.calcular.filter((c) => c.funcion !== "contar" && c.funcion !== "sumar").map((c) => c.nombre));
  const sums = Object.fromEntries(columns
    .filter((name) => fields[name].kind === "numero" && !noSum.has(name) && !/^dias|^minimo/.test(name))
    .map((name) => [name, round(rows.reduce((total, row) => total + Number(row.values[name] ?? 0), 0))]));
  const total = rows.length;
  return { query, dataset: data, fields, columns, rows: query.limite > 0 ? rows.slice(0, query.limite) : rows, total, sums };
}

/** Lo que ve la IA: referencias en vez de nombres y aviso en vez de textos libres. */
export function forModel(result: Result, max = 40) {
  return {
    filas_en_total: result.total,
    sumas_de_todas_las_filas: result.sums,
    columnas: result.columns,
    filas: result.rows.slice(0, max).map((row) => result.columns.map((name) => {
      const value = row.values[name];
      const hide = result.fields[name].hide;
      if (isEmpty(value)) return null;
      if (hide === "oculto") return "(hay texto: se ve en la tabla)";
      return hide === "persona" ? (row.ids[name] ? refOf(name, row.ids[name]!) : "(sin identificar)") : value;
    })),
    ...(result.rows.length > max ? { aviso: `Ves ${max} de ${result.rows.length} filas. La tabla de la pantalla las muestra todas.` } : {}),
  };
}

/** A quién o a qué corresponde cada texto buscado: así la IA nota si hay dos Pérez o si el nombre está mal escrito. */
export async function lookups(query: Query, source: Source, allowed: Set<string>) {
  const found: Record<string, unknown> = {};
  const filters = [...query.filtros, ...query.cruces.flatMap((c) => c.filtros)];
  for (const { campo, op, valores } of filters) {
    if (op === "vacio" || op === "no_vacio") continue;
    const isPerson = campo === "operario";
    const isItem = campo === "elemento";
    const isPlace = ["sede", "origen", "destino", "desde", "hacia"].includes(campo);
    if (!isPerson && !isItem && !isPlace) continue;
    if (isPerson && !allowed.has("operarios")) continue;
    const list = await (isPerson ? source.employees() : isItem ? source.items() : source.locations());
    const show = (row: (typeof list)[number]) => (isPerson ? `${refOf(campo, row.id)} ${row.job_title || "sin puesto"}, ${row.status}` : row.name);
    for (const wanted of valores) {
      if (REF.test(wanted)) continue;
      const hits = list.filter((row) => (op === "contiene" || isPerson ? matchesText(row.name, wanted, isPerson) : plain(row.name) === plain(wanted)));
      found[`${campo}: ${wanted}`] = hits.length
        ? { coinciden: hits.length, cuales: hits.slice(0, 8).map(show) }
        : { coinciden: 0, parecidos: list.filter((row) => looksLike(row.name, wanted)).slice(0, 5).map(show) };
    }
  }
  return found;
}

const OPS: Record<string, [string, string]> = {
  igual: ["es", "is"], contiene: ["es", "is"], distinto: ["no es", "is not"], mayor_igual: ["desde", "from"],
  menor_igual: ["hasta", "up to"], vacio: ["sin dato", "is empty"], no_vacio: ["con dato", "is not empty"],
};
const shortDate = (value: string) => value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1").replace(/^(\d{4})-(\d{2})$/, "$2/$1");

/** Explicación de dónde salió la respuesta, armada con la consulta real. */
export function describe(result: Result, lang: "es" | "en"): string {
  const t = lang === "en" ? 1 : 0;
  const filtersText = (filters: Filter[], fields: Record<string, Field>) => filters
    .map((f) => `${fields[f.campo][lang].toLowerCase()} ${OPS[f.op][t]} ${f.valores.map(shortDate).join(lang === "en" ? " or " : " o ")}`.trim()).join(", ");
  const { query, dataset: data } = result;
  const main = filtersText(query.filtros, data.fields);
  const crosses = query.cruces.map((c) => {
    const other = DATASETS[c.datos];
    const detail = filtersText(c.filtros, other.fields);
    const link = lang === "en" ? (c.modo === "esta" ? "that appear in" : "that do not appear in") : c.modo === "esta" ? "que figuran en" : "que no figuran en";
    return `, ${link} ${other[lang]}${detail ? ` (${detail})` : ""}`;
  }).join("");
  return `${data[lang]}${main ? `: ${main}` : ""}${crosses}.`;
}
