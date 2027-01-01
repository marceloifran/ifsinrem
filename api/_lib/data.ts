// Qué puede consultar "Preguntar". Cada conjunto lee las tablas con la sesión de la persona,
// así que la base aplica los mismos permisos por empresa que en el resto del sistema.
// Acá se decide qué campos existen: el DNI, el teléfono y las firmas no están en ninguno.

export type Cell = string | number | null;
export interface Row {
  values: Record<string, Cell>;
  /** Identificador de cada persona, ítem o sede, para no mezclar a dos que se llaman igual. */
  ids: Record<string, string | null>;
  link?: string;
}
type Kind = "texto" | "numero" | "fecha";
/** persona: la IA recibe una referencia en vez del nombre. oculto: la IA solo sabe si hay algo escrito. */
export interface Field { kind: Kind; es: string; en: string; hide?: "persona" | "oculto"; help?: string }
export interface Dataset {
  es: string; en: string; help: string; path: string; permission: string;
  fields: Record<string, Field>;
  rows: (source: Source) => Promise<Row[]>;
}
/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;

const PAGE = 1000;
const MAX_ROWS = 50_000;

export class Source {
  private cache = new Map<string, Promise<any>>();
  constructor(
    private url: string,
    private key: string,
    private token: string,
    readonly companyId: string,
    readonly timeZone: string,
    readonly today: string,
  ) {}

  private once<T>(name: string, load: () => Promise<T>): Promise<T> {
    if (!this.cache.has(name)) this.cache.set(name, load());
    return this.cache.get(name)!;
  }

  private async table(path: string): Promise<Raw[]> {
    const rows: Raw[] = [];
    for (;;) {
      const response = await fetch(`${this.url}/rest/v1/${path}&order=id.asc&limit=${PAGE}&offset=${rows.length}`, {
        headers: { apikey: this.key, Authorization: `Bearer ${this.token}` },
      });
      if (!response.ok) throw new Error(`${path.split("?")[0]} respondió ${response.status}`);
      const page = (await response.json()) as Raw[];
      rows.push(...page);
      if (page.length < PAGE) return rows;
      if (rows.length >= MAX_ROWS) throw new Error(`${path.split("?")[0]} tiene demasiadas filas para consultarlas juntas`);
    }
  }

  private own(table: string, select: string) {
    return this.once(table, () => this.table(`${table}?select=${encodeURIComponent(select)}&company_id=eq.${this.companyId}`));
  }

  employees = () => this.own("employees", "id,name,job_title,status,created_at");
  items = () => this.own("inventory_items", "id,name,type,category,unit,min_global_stock,metadata,status,created_at");
  stock = () => this.own("location_stock", "id,location_id,item_id,quantity,min_stock,updated_at");
  locations = () => this.own("locations", "id,name,type,address,city,is_default,status");
  deliveries = () => this.own("epp_deliveries", "id,employee_id,epp_item_id,quantity,delivery_date,status,signed_at,supervisor_id,notes,worker_observations");
  movements = () => this.own("movements_log", "id,item_id,movement_type,quantity,from_location_id,to_location_id,responsible_user_id,employee_id,notes,created_at");
  transfers = () => this.own("transfers", "id,tracking_code,status,origin_location_id,destination_location_id,sender_user_id,receiver_user_id,transport_carrier,remito_number,notes,dispatched_at,received_at,created_at,transfer_items(item_id,requested_qty,dispatched_qty,received_qty,status),transfer_exceptions(item_id,exception_type,declared_qty,actual_qty,difference,notes,resolved,created_at)");
  users = () => this.own("profiles", "id,name");

  async byId(load: () => Promise<Raw[]>): Promise<Map<string, Raw>> {
    return new Map((await load()).map((row) => [row.id, row]));
  }

  /** Día local de una fecha con hora. */
  day(value?: string | null): string | null {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    return new Intl.DateTimeFormat("en-CA", { timeZone: this.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
  }

  daysBetween(from: string | null, to: string | null = this.today): number | null {
    return from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) : null;
  }
}

const text = (es: string, en: string, help?: string): Field => ({ kind: "texto", es, en, help });
const number = (es: string, en: string, help?: string): Field => ({ kind: "numero", es, en, help });
const date = (es: string, en: string, help?: string): Field => ({ kind: "fecha", es, en, help });
const person = (es: string, en: string, help?: string): Field => ({ kind: "texto", es, en, help, hide: "persona" });
const hidden = (es: string, en: string, help?: string): Field => ({ kind: "texto", es, en, help, hide: "oculto" });
const month = text("Mes", "Month", "AAAA-MM, para agrupar o comparar meses");

const yesNo = (value: unknown) => (value ? "sí" : "no");
const spaced = (value?: string | null) => (value ? value.replace(/_/g, " ") : null);
const TRANSFER_STATUS: Record<string, string> = {
  borrador: "borrador", preparada: "borrador", despachada: "en camino", en_transito: "en camino",
  recibida: "recibido", recibida_con_diferencias: "recibido con diferencias", rechazada: "rechazado", cancelada: "cancelado",
};
const MOVEMENTS: Record<string, string> = {
  ingreso_inicial: "stock inicial", ingreso_compra: "ingreso por compra", transferencia_despacho: "salida por traslado",
  transferencia_recepcion: "entrada por traslado", entrega_epp: "entrega de EPP", consumo_interno: "consumo interno",
  asignacion_activo: "asignación de equipo", devolucion_activo: "devolución de equipo", ajuste_inventario: "ajuste de conteo", baja_deterioro: "baja por deterioro",
};

async function transferRows(source: Source) {
  const [transfers, locations, items, users] = await Promise.all([
    source.transfers(), source.byId(source.locations), source.byId(source.items), source.byId(source.users),
  ]);
  return transfers.map((t) => {
    const sent = source.day(t.dispatched_at);
    return {
      raw: t,
      items,
      users,
      base: {
        codigo: t.tracking_code,
        origen: locations.get(t.origin_location_id)?.name ?? null,
        destino: locations.get(t.destination_location_id)?.name ?? null,
        estado: TRANSFER_STATUS[t.status] ?? t.status,
        despachado: sent,
        mes: (sent ?? source.day(t.created_at))?.slice(0, 7) ?? null,
      } as Record<string, Cell>,
      ids: { origen: t.origin_location_id, destino: t.destination_location_id } as Row["ids"],
    };
  });
}

export const DATASETS: Record<string, Dataset> = {
  operarios: {
    es: "Operarios", en: "Workers", path: "/operarios", permission: "view_operarios",
    help: "Un registro por trabajador, también los que nunca recibieron nada.",
    fields: {
      operario: person("Operario", "Worker"),
      puesto: text("Puesto", "Job title"),
      estado: text("Estado", "Status", "activo o inactivo"),
      alta: date("Alta", "Added", "día en que se cargó en el sistema, no cuándo entró a la empresa"),
      entregas: number("Entregas", "Deliveries"),
      entregas_sin_firmar: number("Sin firmar", "Unsigned"),
      ultima_entrega: date("Última entrega", "Last delivery", "vacío si nunca recibió nada"),
      dias_desde_ultima_entrega: number("Días desde la última", "Days since last"),
    },
    async rows(source) {
      const [employees, deliveries] = await Promise.all([source.employees(), source.deliveries()]);
      const byEmployee = new Map<string, Raw[]>();
      deliveries.forEach((d) => byEmployee.set(d.employee_id, [...(byEmployee.get(d.employee_id) ?? []), d]));
      return employees.map((e) => {
        const own = byEmployee.get(e.id) ?? [];
        const last = own.map((d) => d.delivery_date as string).sort().at(-1) ?? null;
        return {
          ids: { operario: e.id },
          values: {
            operario: e.name, puesto: e.job_title || null, estado: e.status, alta: source.day(e.created_at),
            entregas: own.length, entregas_sin_firmar: own.filter((d) => d.status === "pendiente").length,
            ultima_entrega: last, dias_desde_ultima_entrega: source.daysBetween(last),
          },
        };
      });
    },
  },
  entregas: {
    es: "Entregas de EPP", en: "PPE deliveries", path: "/operarios", permission: "view_operarios",
    help: "Un registro por elemento entregado a un trabajador.",
    fields: {
      fecha: date("Fecha", "Date"), mes: month,
      operario: person("Operario", "Worker"),
      puesto: text("Puesto", "Job title"),
      elemento: text("Elemento", "Item"), categoria: text("Categoría", "Category"),
      marca: text("Marca", "Brand"), modelo: text("Modelo", "Model"),
      cantidad: number("Cantidad", "Quantity"),
      estado: text("Estado", "Status", "firmada o pendiente de firma"),
      firmada_el: date("Firmada el", "Signed on"),
      dias: number("Días", "Days", "días desde la entrega hasta hoy"),
      entregado_por: person("Entregado por", "Delivered by", "usuario del sistema que la registró"),
      observaciones: hidden("Observaciones", "Remarks", "lo que escribió el trabajador al firmar"),
      notas: hidden("Notas", "Notes"),
    },
    async rows(source) {
      const [deliveries, employees, items, users] = await Promise.all([
        source.deliveries(), source.byId(source.employees), source.byId(source.items), source.byId(source.users),
      ]);
      return deliveries.map((d) => {
        const employee = employees.get(d.employee_id);
        const item = items.get(d.epp_item_id);
        const signed = d.status === "firmado";
        return {
          ids: { operario: d.employee_id, elemento: d.epp_item_id, entregado_por: d.supervisor_id },
          link: signed ? `/verificar-constancia/${d.id}` : undefined,
          values: {
            fecha: d.delivery_date, mes: d.delivery_date?.slice(0, 7) ?? null,
            operario: employee?.name ?? null, puesto: employee?.job_title || null,
            elemento: item?.name ?? null, categoria: item?.category || null,
            marca: item?.metadata?.brand || null, modelo: item?.metadata?.type_model || null,
            cantidad: d.quantity ?? 0, estado: signed ? "firmada" : "pendiente de firma",
            firmada_el: source.day(d.signed_at), dias: source.daysBetween(d.delivery_date),
            entregado_por: users.get(d.supervisor_id)?.name ?? null,
            observaciones: d.worker_observations || null, notas: d.notes || null,
          },
        };
      });
    },
  },
  stock: {
    es: "Stock por sede", en: "Stock by site", path: "/inventario", permission: "view_inventario",
    help: "Cuánto hay de cada ítem en cada sede.",
    fields: {
      sede: text("Sede", "Site"), elemento: text("Elemento", "Item"), categoria: text("Categoría", "Category"),
      unidad: text("Unidad", "Unit"), cantidad: number("Cantidad", "Quantity"),
      minimo: number("Mínimo", "Minimum", "0 si nadie cargó un mínimo"),
      faltan: number("Faltan", "Short by", "unidades que faltan para llegar al mínimo"),
      estado: text("Estado", "Status", "sin stock, bajo el mínimo, alcanza, o sin mínimo cargado"),
      actualizado: date("Último cambio", "Last change"),
    },
    async rows(source) {
      const [stock, items, locations] = await Promise.all([source.stock(), source.byId(source.items), source.byId(source.locations)]);
      return stock.flatMap((s) => {
        const item = items.get(s.item_id);
        if (!item || item.status === "inactivo") return [];
        const quantity = s.quantity ?? 0;
        const min = s.min_stock ?? 0;
        return [{
          ids: { sede: s.location_id, elemento: s.item_id },
          values: {
            sede: locations.get(s.location_id)?.name ?? null, elemento: item.name, categoria: item.category || null,
            unidad: item.unit ?? null, cantidad: quantity, minimo: min, faltan: Math.max(0, min - quantity),
            estado: quantity === 0 ? "sin stock" : min === 0 ? "sin mínimo cargado" : quantity < min ? "bajo el mínimo" : "alcanza",
            actualizado: source.day(s.updated_at),
          },
        }];
      });
    },
  },
  catalogo: {
    es: "Inventario", en: "Inventory", path: "/inventario", permission: "view_inventario",
    help: "Un registro por ítem, con el total entre todas las sedes.",
    fields: {
      elemento: text("Elemento", "Item"), tipo: text("Tipo", "Type", "epp, consumible, insumo, repuesto o activo"),
      categoria: text("Categoría", "Category"), marca: text("Marca", "Brand"), modelo: text("Modelo", "Model"),
      unidad: text("Unidad", "Unit"), stock_total: number("Stock total", "Total stock"),
      minimo_global: number("Mínimo", "Minimum", "0 si nadie cargó un mínimo"),
      certificado: text("Certificado", "Certified"), organismo: text("Organismo", "Certified by"),
      numero_certificado: text("N.º de certificado", "Certificate no."),
      estado: text("Estado", "Status", "activo o inactivo"),
    },
    async rows(source) {
      const [items, stock] = await Promise.all([source.items(), source.stock()]);
      const totals = new Map<string, number>();
      stock.forEach((s) => totals.set(s.item_id, (totals.get(s.item_id) ?? 0) + (s.quantity ?? 0)));
      return items.map((i) => ({
        ids: { elemento: i.id },
        values: {
          elemento: i.name, tipo: i.type, categoria: i.category || null, marca: i.metadata?.brand || null,
          modelo: i.metadata?.type_model || i.metadata?.model || null, unidad: i.unit ?? null,
          stock_total: totals.get(i.id) ?? 0, minimo_global: i.min_global_stock ?? 0,
          certificado: i.metadata?.certified || null,
          organismo: i.metadata?.certification_body || i.metadata?.certifying_body || null,
          numero_certificado: i.metadata?.certification_number || i.metadata?.certificate_number || null, estado: i.status,
        },
      }));
    },
  },
  traslados: {
    es: "Transferencias", en: "Transfers", path: "/transferencias", permission: "view_transfers",
    help: "Un registro por envío entre sedes.",
    fields: {
      codigo: text("Código", "Code"), origen: text("Origen", "From"), destino: text("Destino", "To"),
      estado: text("Estado", "Status", "borrador, en camino, recibido, recibido con diferencias, rechazado o cancelado"),
      despachado: date("Despachado", "Dispatched"), recibido: date("Recibido", "Received"), mes: month,
      dias_de_viaje: number("Días de viaje", "Days in transit", "hasta que llegó, o hasta hoy si sigue en camino"),
      unidades_enviadas: number("Enviadas", "Sent"), unidades_recibidas: number("Recibidas", "Received units"),
      diferencias_sin_resolver: number("Diferencias abiertas", "Open differences"),
      transportista: text("Transportista", "Carrier"), remito: text("Remito", "Delivery note"),
      enviado_por: person("Enviado por", "Sent by"), recibido_por: person("Recibido por", "Received by"),
      notas: hidden("Notas", "Notes"),
    },
    async rows(source) {
      return (await transferRows(source)).map(({ raw: t, base, ids, users }) => {
        const received = source.day(t.received_at);
        const sum = (key: string) => (t.transfer_items ?? []).reduce((total: number, i: Raw) => total + (i[key] ?? 0), 0);
        return {
          ids: { ...ids, enviado_por: t.sender_user_id, recibido_por: t.receiver_user_id },
          values: {
            ...base, recibido: received,
            dias_de_viaje: received || base.estado === "en camino" ? source.daysBetween(base.despachado as string | null, received ?? source.today) : null,
            unidades_enviadas: sum("dispatched_qty"), unidades_recibidas: sum("received_qty"),
            diferencias_sin_resolver: (t.transfer_exceptions ?? []).filter((e: Raw) => !e.resolved).length,
            transportista: t.transport_carrier || null, remito: t.remito_number || null,
            enviado_por: users.get(t.sender_user_id)?.name ?? null, recibido_por: users.get(t.receiver_user_id)?.name ?? null,
            notas: t.notes || null,
          },
        };
      });
    },
  },
  traslado_items: {
    es: "Contenido de las transferencias", en: "Transfer contents", path: "/transferencias", permission: "view_transfers",
    help: "Un registro por ítem dentro de cada envío.",
    fields: {
      codigo: text("Código", "Code"), origen: text("Origen", "From"), destino: text("Destino", "To"),
      estado: text("Estado", "Status", "el del envío, igual que en traslados"),
      despachado: date("Despachado", "Dispatched"), mes: month,
      elemento: text("Elemento", "Item"), categoria: text("Categoría", "Category"),
      enviadas: number("Enviadas", "Sent"), recibidas: number("Recibidas", "Received", "vacío si todavía no llegó"),
    },
    async rows(source) {
      return (await transferRows(source)).flatMap(({ raw: t, base, ids, items }) =>
        (t.transfer_items ?? []).map((i: Raw) => ({
          ids: { ...ids, elemento: i.item_id },
          values: {
            ...base, elemento: items.get(i.item_id)?.name ?? null, categoria: items.get(i.item_id)?.category || null,
            enviadas: i.dispatched_qty ?? 0, recibidas: i.received_qty ?? null,
          },
        })));
    },
  },
  diferencias: {
    es: "Diferencias en transferencias", en: "Transfer differences", path: "/transferencias", permission: "view_transfers",
    help: "Un registro por faltante, sobrante o daño que se anotó al recibir un envío.",
    fields: {
      fecha: date("Fecha", "Date"), mes: month, codigo: text("Código", "Code"),
      origen: text("Origen", "From"), destino: text("Destino", "To"),
      elemento: text("Elemento", "Item"), tipo: text("Tipo", "Type", "faltante, sobrante, dano, producto incorrecto o transferencia demorada"),
      enviadas: number("Enviadas", "Sent"), llegaron: number("Llegaron", "Arrived"), diferencia: number("Diferencia", "Difference"),
      resuelta: text("Resuelta", "Resolved", "sí o no"), notas: hidden("Notas", "Notes"),
    },
    async rows(source) {
      return (await transferRows(source)).flatMap(({ raw: t, base, ids, items }) =>
        (t.transfer_exceptions ?? []).map((e: Raw) => {
          const day = source.day(e.created_at);
          return {
            ids: { ...ids, elemento: e.item_id },
            values: {
              fecha: day, mes: day?.slice(0, 7) ?? null, codigo: base.codigo, origen: base.origen, destino: base.destino,
              elemento: items.get(e.item_id)?.name ?? null, tipo: spaced(e.exception_type),
              enviadas: e.declared_qty, llegaron: e.actual_qty, diferencia: e.difference, resuelta: yesNo(e.resolved), notas: e.notes || null,
            },
          };
        }));
    },
  },
  movimientos: {
    es: "Movimientos de stock", en: "Stock movements", path: "/inventario?view=movements", permission: "view_inventario",
    help: "Historial de todo lo que entró y salió del stock.",
    fields: {
      fecha: date("Fecha", "Date"), mes: month,
      tipo: text("Tipo", "Type", Object.values(MOVEMENTS).join(", ")),
      elemento: text("Elemento", "Item"), categoria: text("Categoría", "Category"), cantidad: number("Cantidad", "Quantity"),
      desde: text("Desde", "From"), hacia: text("Hacia", "To"),
      responsable: person("Responsable", "By", "usuario del sistema"), operario: person("Operario", "Worker"),
      notas: hidden("Notas", "Notes"),
    },
    async rows(source) {
      const [movements, items, locations, users, employees] = await Promise.all([
        source.movements(), source.byId(source.items), source.byId(source.locations), source.byId(source.users), source.byId(source.employees),
      ]);
      return movements.map((m) => {
        const day = source.day(m.created_at);
        return {
          ids: { elemento: m.item_id, desde: m.from_location_id, hacia: m.to_location_id, responsable: m.responsible_user_id, operario: m.employee_id },
          values: {
            fecha: day, mes: day?.slice(0, 7) ?? null, tipo: MOVEMENTS[m.movement_type] ?? spaced(m.movement_type),
            elemento: items.get(m.item_id)?.name ?? null, categoria: items.get(m.item_id)?.category || null, cantidad: m.quantity,
            desde: locations.get(m.from_location_id)?.name ?? null, hacia: locations.get(m.to_location_id)?.name ?? null,
            responsable: users.get(m.responsible_user_id)?.name ?? null, operario: employees.get(m.employee_id)?.name ?? null, notas: m.notes || null,
          },
        };
      });
    },
  },
  sedes: {
    es: "Ubicaciones", en: "Locations", path: "/ubicaciones", permission: "view_locations",
    help: "Un registro por depósito, planta, obra o pañol.",
    fields: {
      sede: text("Sede", "Site"), tipo: text("Tipo", "Type"), ciudad: text("Ciudad", "City"), direccion: text("Dirección", "Address"),
      principal: text("Principal", "Main", "sí o no"), estado: text("Estado", "Status", "activo o inactivo"),
      unidades: number("Unidades", "Units"), elementos_distintos: number("Elementos distintos", "Different items"),
    },
    async rows(source) {
      const [locations, stock] = await Promise.all([source.locations(), source.stock()]);
      return locations.map((l) => {
        const own = stock.filter((s) => s.location_id === l.id && s.quantity > 0);
        return {
          ids: { sede: l.id },
          values: {
            sede: l.name, tipo: l.type === "panol" ? "pañol" : l.type, ciudad: l.city || null, direccion: l.address || null,
            principal: yesNo(l.is_default), estado: l.status, unidades: own.reduce((total, s) => total + s.quantity, 0), elementos_distintos: own.length,
          },
        };
      });
    },
  },
};
