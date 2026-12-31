import { supabase } from '@/integrations/supabase/client';
import { trackEvent } from '@/lib/telemetry';
import type jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { fetchAll } from '@/lib/fetchAll';
import { displayDate } from '@/lib/localDate';

// Type definitions matching the database schema
export interface Employee {
  id: string;
  company_id: string;
  name: string;
  dni_cuil: string;
  file_number: string | null;
  job_title: string | null;
  phone: string | null;
  status: string; // 'activo' | 'inactivo'
  created_at: string;
  updated_at: string;
  job_description?: string | null;
  required_epps?: string | null;
}

export interface EPPItem {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  category: string | null; // 'cabeza', 'manos', etc.
  stock: number;
  created_at: string;
  updated_at: string;
  status?: 'activo' | 'inactivo';
  type_model?: string | null;
  brand?: string | null;
  certified?: string | null;
  certification_body?: string | null; // 'IRAM', 'IQC', 'UL'
  certification_number?: string | null;
}

export interface EPPDelivery {
  id: string;
  company_id: string;
  employee_id: string;
  epp_item_id: string;
  quantity: number;
  delivery_date: string;
  supervisor_id: string;
  signature_path: string | null;
  status: string; // 'pendiente' | 'firmado'
  signed_at: string | null;
  ip_address?: string | null;
  geolocation?: string | null;
  device_info?: string | null;
  hash_sha256?: string | null;
  signature_sha256?: string | null;
  worker_observations?: string | null;
  accepted_statement?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  company?: { name: string; cuit?: string | null; logo_url?: string | null };
  employee?: { id?: string; name: string; dni_cuil: string; job_title: string | null; job_description?: string | null; file_number?: string | null; company_id?: string };
  epp_item?: { name: string; category: string | null; type_model?: string | null; brand?: string | null; certified?: string | null; certification_body?: string | null; certification_number?: string | null };
}

// ─── EMPLOYEES CRUD ──────────────────────────────────────────────────────────

export async function getEmployees(companyId: string): Promise<Employee[]> {
  return fetchAll<Employee>((from, to) => (supabase as any)
    .from('employees')
    .select('*')
    .eq('company_id', companyId)
    .order('name', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to));
}

export async function addEmployee(
  companyId: string,
  employee: Omit<Employee, 'id' | 'company_id' | 'created_at' | 'updated_at'>
): Promise<Employee> {
  const { data, error } = await (supabase as any)
    .from('employees')
    .insert({ ...employee, company_id: companyId })
    .select()
    .single();

  if (error) throw error;
  trackEvent(companyId, 'employee_created');
  return data as Employee;
}

export async function addEmployeesBulk(
  companyId: string,
  employees: Omit<Employee, 'id' | 'company_id' | 'created_at' | 'updated_at'>[]
): Promise<number> {
  if (!employees.length) return 0;
  const rowsToInsert = employees.map(emp => ({ ...emp, company_id: companyId }));
  const { data, error } = await (supabase as any)
    .from('employees')
    .insert(rowsToInsert)
    .select('id');

  if (error) throw error;
  trackEvent(companyId, 'employee_created', { bulk: true, count: data?.length || employees.length });
  return data?.length || 0;
}

export async function updateEmployee(
  employeeId: string,
  updates: Partial<Omit<Employee, 'id' | 'company_id' | 'created_at' | 'updated_at'>>
): Promise<Employee> {
  const { data, error } = await (supabase as any)
    .from('employees')
    .update(updates)
    .eq('id', employeeId)
    .select()
    .single();

  if (error) throw error;
  return data as Employee;
}

// ─── EPP ITEMS CRUD ──────────────────────────────────────────────────────────
// Canonical catalog: inventory_items (type='epp'). EPP-specific attributes
// (type_model, brand, certifications) live in the metadata JSONB column and
// stock is the sum of location_stock across the company's locations.

const EPP_ITEM_TYPE = 'epp';

function eppMetadataFromItem(item: Partial<EPPItem>): Record<string, any> {
  return {
    type_model: item.type_model ?? null,
    brand: item.brand ?? null,
    certified: item.certified ?? null,
    certification_body: item.certification_body ?? null,
    certification_number: item.certification_number ?? null,
  };
}

function mapInventoryRowToEPPItem(row: any, stockByItem: Map<string, number>): EPPItem {
  const m = row.metadata || {};
  return {
    id: row.id,
    company_id: row.company_id,
    name: row.name,
    description: row.description ?? null,
    category: row.category ?? null,
    stock: stockByItem.get(row.id) ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    status: row.status,
    type_model: m.type_model ?? null,
    brand: m.brand ?? null,
    certified: m.certified ?? null,
    certification_body: m.certification_body ?? null,
    certification_number: m.certification_number ?? null,
  };
}

async function getEPPStockTotals(companyId: string, itemId?: string): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  const rows = await fetchAll<{ item_id: string; quantity: number }>((from, to) => {
    let query = (supabase as any).from('location_stock').select('item_id, quantity').eq('company_id', companyId);
    if (itemId) query = query.eq('item_id', itemId);
    return query.order('id', { ascending: true }).range(from, to);
  });
  rows.forEach((row) => totals.set(row.item_id, (totals.get(row.item_id) || 0) + (row.quantity || 0)));
  return totals;
}

/** Cambia el stock total de un ítem. La base lo reparte entre las sedes y deja el movimiento anotado. */
async function adjustItemStock(itemId: string, change: { total: number } | { delta: number }, reason: string): Promise<void> {
  const { error } = await (supabase as any).rpc('adjust_item_stock', {
    p_item_id: itemId,
    p_total: 'total' in change ? change.total : null,
    p_delta: 'delta' in change ? change.delta : null,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function getEPPItems(companyId: string): Promise<EPPItem[]> {
  const [rows, stockByItem] = await Promise.all([
    fetchAll<any>((from, to) => (supabase as any)
      .from('inventory_items')
      .select('*')
      .eq('company_id', companyId)
      .eq('type', EPP_ITEM_TYPE)
      .eq('status', 'activo')
      .order('name', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)),
    getEPPStockTotals(companyId),
  ]);
  return rows.map((r) => mapInventoryRowToEPPItem(r, stockByItem));
}

export async function addEPPItem(
  companyId: string,
  item: Omit<EPPItem, 'id' | 'company_id' | 'created_at' | 'updated_at'>
): Promise<EPPItem> {
  const { data, error } = await (supabase as any)
    .from('inventory_items')
    .insert(eppItemRow(companyId, item))
    .select()
    .single();

  if (error) throw error;
  trackEvent(companyId, 'epp_item_created', { category: item.category ?? null });

  if (item.stock > 0) {
    try {
      await adjustItemStock(data.id, { total: item.stock }, 'Stock inicial');
    } catch (err) {
      throw new Error(`El ítem se creó, pero sin stock inicial: ${(err as Error).message}`);
    }
  }
  return mapInventoryRowToEPPItem(data, new Map([[data.id, item.stock || 0]]));
}

// Los datos propios del EPP van en metadata: inventory_items no tiene esas columnas.
function eppItemRow(companyId: string, item: Omit<EPPItem, 'id' | 'company_id' | 'created_at' | 'updated_at'>) {
  return {
    name: item.name,
    description: item.description ?? null,
    category: item.category ?? null,
    type: EPP_ITEM_TYPE,
    unit: 'unidad',
    min_global_stock: 5,
    metadata: eppMetadataFromItem(item),
    status: 'activo',
    company_id: companyId,
  };
}

export async function addEPPItemsBulk(
  companyId: string,
  items: Omit<EPPItem, 'id' | 'company_id' | 'created_at' | 'updated_at'>[]
): Promise<number> {
  if (!items.length) return 0;
  const rowsToInsert = items.map((item) => eppItemRow(companyId, item));
  const { data, error } = await (supabase as any)
    .from('inventory_items')
    .insert(rowsToInsert)
    .select('id');

  if (error) throw error;
  trackEvent(companyId, 'epp_item_created', { bulk: true, count: data?.length || items.length });

  const withStock = items
    .map((item, i) => ({ id: data?.[i]?.id as string | undefined, stock: item.stock }))
    .filter((row): row is { id: string; stock: number } => !!row.id && row.stock > 0);
  // El primero va solo porque puede tener que crear la ubicación por defecto.
  let failed = 0;
  for (let from = 0; from < withStock.length; from += from === 0 ? 1 : 10) {
    const batch = withStock.slice(from, from === 0 ? 1 : from + 10);
    const results = await Promise.allSettled(batch.map((row) => adjustItemStock(row.id, { total: row.stock }, 'Stock inicial importado')));
    failed += results.filter((result) => result.status === 'rejected').length;
  }
  if (failed) throw new Error(`Se importaron ${data.length} ítems, pero ${failed} quedaron sin stock inicial. Cargalo desde Inventario.`);

  return data?.length || 0;
}

export async function updateEPPItem(
  itemId: string,
  updates: Partial<Omit<EPPItem, 'id' | 'company_id' | 'created_at' | 'updated_at'>>
): Promise<EPPItem> {
  const { stock, ...fields } = updates;

  const patch: Record<string, any> = {
    ...fields,
    updated_at: new Date().toISOString(),
  };
  // EPP-specific attributes live in metadata, not as inventory_items columns
  for (const k of ['stock', 'type_model', 'brand', 'certified', 'certification_body', 'certification_number']) {
    delete patch[k];
  }

  if (
    fields.type_model !== undefined || fields.brand !== undefined ||
    fields.certified !== undefined || fields.certification_body !== undefined ||
    fields.certification_number !== undefined
  ) {
    const { data: current } = await (supabase as any)
      .from('inventory_items')
      .select('metadata')
      .eq('id', itemId)
      .single();
    patch.metadata = {
      ...(current?.metadata || {}),
      ...eppMetadataFromItem(fields),
    };
  }

  const { data, error } = await (supabase as any)
    .from('inventory_items')
    .update(patch)
    .eq('id', itemId)
    .select()
    .single();

  if (error) throw error;

  if (stock !== undefined) await adjustItemStock(itemId, { total: stock }, 'Edición del ítem');

  const stockByItem = await getEPPStockTotals(data.company_id, data.id);
  return mapInventoryRowToEPPItem(data, stockByItem);
}

export async function deleteEPPItem(itemId: string): Promise<void> {
  // Soft delete: preserves delivery history (epp_deliveries FK is RESTRICT)
  const { error } = await (supabase as any)
    .from('inventory_items')
    .update({ status: 'inactivo', updated_at: new Date().toISOString() })
    .eq('id', itemId);

  if (error) throw error;
}

/** Suma o resta unidades al stock de un ítem. */
export async function adjustEPPStock(itemId: string, delta: number, reason: string): Promise<void> {
  await adjustItemStock(itemId, { delta }, reason);
}

// ─── EPP DELIVERIES ──────────────────────────────────────────────────────────

// inventory_items stores EPP attributes inside metadata JSONB; flatten them
// back into the shape the UI expects on delivery.epp_item.
function flattenDeliveryItem(delivery: any): any {
  if (!delivery?.epp_item) return delivery;
  const m = delivery.epp_item.metadata || {};
  return {
    ...delivery,
    epp_item: {
      ...delivery.epp_item,
      type_model: m.type_model ?? null,
      brand: m.brand ?? null,
      certified: m.certified ?? null,
      certification_body: m.certification_body ?? null,
      certification_number: m.certification_number ?? null,
      metadata: undefined,
    },
  };
}

const DELIVERY_EPP_ITEM_SELECT = 'epp_item:inventory_items(name, category, metadata)';

export async function getEPPDeliveries(companyId: string): Promise<EPPDelivery[]> {
  const rows = await fetchAll<any>((from, to) => (supabase as any)
    .from('epp_deliveries')
    .select(`*, employee:employees(name, dni_cuil, job_title), ${DELIVERY_EPP_ITEM_SELECT}`)
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to));
  return rows.map(flattenDeliveryItem) as EPPDelivery[];
}

export async function getEmployeeEPPDeliveries(
  companyId: string,
  employeeId: string,
  from = 0,
  pageSize = 25,
): Promise<EPPDelivery[]> {
  const { data, error } = await (supabase as any)
    .from('epp_deliveries')
    .select(`id, company_id, employee_id, epp_item_id, quantity, delivery_date, supervisor_id, signature_path, status, signed_at, ip_address, geolocation, device_info, hash_sha256, notes, worker_observations, created_at, updated_at, ${DELIVERY_EPP_ITEM_SELECT}`)
    .eq('company_id', companyId)
    .eq('employee_id', employeeId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, from + pageSize - 1);

  if (error) throw error;
  return (data || []).map(flattenDeliveryItem) as EPPDelivery[];
}

export async function getAllEmployeeEPPDeliveries(companyId: string, employeeId: string): Promise<EPPDelivery[]> {
  const pageSize = 500;
  const deliveries: EPPDelivery[] = [];

  for (let from = 0; ; from += pageSize) {
    const page = await getEmployeeEPPDeliveries(companyId, employeeId, from, pageSize);
    deliveries.push(...page);
    if (page.length < pageSize) return deliveries;
  }
}

export async function addEPPDelivery(
  companyId: string,
  delivery: Omit<EPPDelivery, 'id' | 'company_id' | 'signature_path' | 'signed_at' | 'created_at' | 'updated_at'>
): Promise<EPPDelivery> {
  const { data, error } = await (supabase as any)
    .from('epp_deliveries')
    .insert({ ...delivery, company_id: companyId })
    .select(`*, employee:employees(name, dni_cuil, job_title), ${DELIVERY_EPP_ITEM_SELECT}`)
    .single();

  if (error) throw error;
  trackEvent(companyId, 'epp_delivery_created', { quantity: delivery.quantity ?? null });
  return flattenDeliveryItem(data) as any;
}

/** Anula una entrega que todavía no se firmó. Las firmadas no se pueden borrar. */
export async function deletePendingDelivery(deliveryId: string): Promise<void> {
  const { data, error } = await (supabase as any)
    .from('epp_deliveries')
    .delete()
    .eq('id', deliveryId)
    .eq('status', 'pendiente')
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('La entrega ya está firmada o no tenés permiso para anularla.');
}

// Check if a worker has signed any EPP delivery in the past
export async function checkWorkerHasSignedBefore(employeeId: string): Promise<boolean> {
  if (!employeeId) return false;
  try {
    const { count, error } = await (supabase as any)
      .from('epp_deliveries')
      .select('id', { count: 'exact', head: true })
      .eq('employee_id', employeeId)
      .eq('status', 'firmado');

    if (error || !count) return false;
    return count > 0;
  } catch (err) {
    console.error("Error checking worker signature history:", err);
    return false;
  }
}

/** Resultado que da la base al volver a calcular la huella de una entrega. */
export type DeliveryIntegrity = 'valida' | 'alterada' | 'no_comprobable' | 'pendiente';

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Helper to fetch client IP address with fallback
async function fetchClientIP(): Promise<string> {
  try {
    const res = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(3000) });
    const data = await res.json();
    return data.ip || 'Red de Obra / Local';
  } catch (err) {
    return 'Red de Obra / Local';
  }
}

// Helper to fetch GPS Geolocation if granted
function fetchClientGeolocation(): Promise<string> {
  return new Promise((resolve) => {
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
        },
        () => resolve('GPS No Habilitado / Obra'),
        { timeout: 4000 }
      );
    } else {
      resolve('GPS No Soportado');
    }
  });
}

export interface SignatureAudit {
  ip_address: string;
  geolocation: string;
}

/** Junta la ubicación y la IP; se pide al abrir la firma para no esperarlas al confirmar. */
export async function collectSignatureAudit(): Promise<SignatureAudit> {
  const [ip_address, geolocation] = await Promise.all([fetchClientIP(), fetchClientGeolocation()]);
  return { ip_address, geolocation };
}

export interface SignatureDetails {
  /** Lo que el trabajador quiso dejar anotado, por ejemplo que faltó un elemento. */
  observations?: string;
  /** Texto que se le mostró antes de firmar. */
  statement?: string;
}

// Sign a delivery with an in-situ tactile signature (base64 string) + Full Audit Trail
export async function signEPPDelivery(
  deliveryId: string,
  signatureBase64: string,
  auditInProgress?: Promise<SignatureAudit> | null,
  { observations, statement }: SignatureDetails = {}
): Promise<EPPDelivery> {
  // Se guardan antes de firmar para que queden dentro de la huella; después la entrega ya no se puede tocar.
  const { data: prepared, error: detailsError } = await (supabase as any)
    .from('epp_deliveries')
    .update({ worker_observations: observations?.trim() || null, accepted_statement: statement || null })
    .eq('id', deliveryId)
    .eq('status', 'pendiente')
    .select('id');
  if (detailsError) throw new Error(detailsError.message);
  if (!prepared?.length) throw new Error('La entrega ya está firmada o no tenés permiso para firmarla.');

  // Convert base64 dataURL to Blob
  const res = await fetch(signatureBase64);
  const blob = await res.blob();
  const fileName = `${deliveryId}_sig.png`;
  const filePath = `signatures/${fileName}`;

  // La imagen se sube mientras terminan de llegar la ubicación y la IP
  const [{ error: uploadError }, audit] = await Promise.all([
    supabase.storage
      .from('signatures')
      .upload(filePath, blob, {
        contentType: 'image/png',
        upsert: true,
      }),
    auditInProgress ?? collectSignatureAudit(),
  ]);

  if (uploadError) throw uploadError;

  const deviceInfo = typeof navigator !== 'undefined' ? navigator.userAgent : 'Mobile Browser';

  // The server computes the SHA-256 over the full signature bytes and a
  // canonical payload, and records the signature timestamp itself.
  const { data, error } = await supabase.functions.invoke('sign-delivery', {
    body: {
      delivery_id: deliveryId,
      signature_path: filePath,
      ip_address: audit.ip_address,
      geolocation: audit.geolocation,
      device_info: deviceInfo,
    },
  });

  if (error) throw error;
  if (data?.success === false) throw new Error(data?.error || 'No se pudo registrar la firma.');
  return flattenDeliveryItem(data.delivery) as EPPDelivery;
}

export async function getSignatureUrl(filePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('signatures')
    .createSignedUrl(filePath, 3600);

  if (error || !data?.signedUrl) {
    throw error || new Error("No se pudo generar un enlace seguro para la firma.");
  }

  return data.signedUrl;
}

async function fetchSignatureAsBase64(path: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.storage
      .from('signatures')
      .download(path);

    if (error || !data) {
      throw error || new Error("No se pudo descargar la firma desde el storage");
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(data);
    });
  } catch (err) {
    console.error("Error cargando firma para PDF:", err);
    return null;
  }
}

async function fetchUrlAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  } catch (err) {
    console.error("Error cargando logo para PDF:", err);
    return null;
  }
}

// ─── PDF GENERATION (FORMULARIO 299 SRT EXACT LAYOUT) ──────────────────────────

export async function buildForm299PDF(
  companyInfo: { name: string; cuit: string | null },
  employeeInfo: Employee,
  deliveries: EPPDelivery[],
  signatureUrls: Record<string, string> = {}
): Promise<jsPDF> {
  // El generador de PDF pesa más que el resto de la pantalla: se baja recién al usarlo.
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new JsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // 1. Fetch complete data from Supabase to ensure extended fields are filled
  const { data: companyData } = await (supabase as any)
    .from('companies')
    .select('*')
    .eq('id', employeeInfo.company_id)
    .single();

  const company: any = companyData || {
    name: companyInfo.name,
    cuit: companyInfo.cuit,
    address: "",
    city: "",
    zip_code: "",
    state: "",
    logo_url: null,
  };

  const { data: employeeData } = await (supabase as any)
    .from('employees')
    .select('*')
    .eq('id', employeeInfo.id)
    .single();

  const employee: Employee = employeeData || employeeInfo;

  // Preload company logo if configured
  let companyLogoBase64: string | null = null;
  if (company.logo_url) {
    companyLogoBase64 = await fetchUrlAsBase64(company.logo_url);
  }

  // 2. Preload signatures to embed directly into cells
  const preloadedSignatures = await Promise.all(
    deliveries.map(async (d) => {
      if (d.status === 'firmado' && d.signature_path) {
        // La página pública no puede leer el archivo, pero recibe un enlace temporal
        const base64 = signatureUrls[d.id]
          ? await fetchUrlAsBase64(signatureUrls[d.id])
          : await fetchSignatureAsBase64(d.signature_path);
        return { id: d.id, base64 };
      }
      return { id: d.id, base64: null };
    })
  );
  const sigMap = new Map(preloadedSignatures.map((s) => [s.id, s.base64]));

  // ─── DRAW METADATA GRID (EXACTLY MATCHING USER SCREENSHOT) ───────────────────
  
  // Y position start
  const startY = 15;

  // Set line properties
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);

  // Outer border box (190mm wide, 85mm tall)
  doc.rect(10, startY, 190, 85);

  // Horizontal separators
  doc.line(10, startY + 15, 200, startY + 15); // Split title
  doc.line(10, startY + 25, 200, startY + 25); // Split Razon Social
  doc.line(10, startY + 37, 200, startY + 37); // Split Direccion
  doc.line(10, startY + 47, 200, startY + 47); // Split Trabajador name
  doc.line(10, startY + 59, 200, startY + 59); // Split headers for job desc / EPP list

  // Vertical separators
  doc.line(170, startY, 170, startY + 15); // Title right box (Logo)

  // Razon Social row splits
  doc.line(38, startY + 15, 38, startY + 25);
  doc.line(68, startY + 15, 68, startY + 25);
  doc.line(110, startY + 15, 110, startY + 25);

  // Direccion row splits (Adjusted to span 10mm-200mm seamlessly without unused right box)
  doc.line(32, startY + 25, 32, startY + 37);
  doc.line(78, startY + 25, 78, startY + 37);
  doc.line(95, startY + 25, 95, startY + 37);
  doc.line(125, startY + 25, 125, startY + 37);
  doc.line(135, startY + 25, 135, startY + 37);
  doc.line(148, startY + 25, 148, startY + 37);
  doc.line(168, startY + 25, 168, startY + 37);

  // Trabajador row splits
  doc.line(45, startY + 37, 45, startY + 47);
  doc.line(110, startY + 37, 110, startY + 47);
  doc.line(130, startY + 37, 130, startY + 47);

  // Job description & required EPP split
  doc.line(68, startY + 47, 68, startY + 85);

  // ─── POPULATE GRID LABELS AND VALUES ─────────────────────────────────────────
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);

  // Top Title
  doc.setFontSize(9);
  doc.text("CONSTANCIA DE ENTREGA DE ROPA Y TRABAJO Y ELEMENTOS DE PROTECCION", 90, startY + 5, { align: 'center' });
  doc.text("PERSONAL", 90, startY + 9, { align: 'center' });
  doc.setFontSize(8);
  doc.text("(Resolucion S.R.T N° 299/2011)", 90, startY + 13, { align: 'center' });

  // Top Right Logo Box (Render custom company logo or fallback)
  if (companyLogoBase64) {
    try {
      const logoProperties = doc.getImageProperties(companyLogoBase64);
      const logoBox = { x: 171, y: startY + 1, width: 28, height: 13 };
      const scale = Math.min(
        logoBox.width / logoProperties.width,
        logoBox.height / logoProperties.height,
      );
      const logoWidth = logoProperties.width * scale;
      const logoHeight = logoProperties.height * scale;
      doc.addImage(
        companyLogoBase64,
        logoBox.x + (logoBox.width - logoWidth) / 2,
        logoBox.y + (logoBox.height - logoHeight) / 2,
        logoWidth,
        logoHeight,
        undefined,
        'FAST'
      );
    } catch (err) {
      console.warn("Error dibujando logo empresarial en PDF, aplicando texto alternativo:", err);
      doc.setFontSize(8);
      doc.setTextColor(16, 185, 129);
      doc.text(company.name ? company.name.substring(0, 14) : "EMPRESA", 185, startY + 8, { align: 'center' });
    }
  } else {
    doc.setFontSize(8);
    doc.setTextColor(16, 185, 129); // Emerald color accent
    const displayName = company.name ? company.name.substring(0, 14) : "EMPRESA";
    doc.text(displayName, 185, startY + 8, { align: 'center' });
  }

  // Reset text color to black
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(8);

  // Razón Social Row
  doc.setFont('Helvetica', 'bold');
  doc.text("Razón Social", 12, startY + 21);
  doc.setFont('Helvetica', 'normal');
  doc.text(company.name || "", 40, startY + 21);

  doc.setFont('Helvetica', 'bold');
  doc.text("C.U.I.T. N°:", 70, startY + 21);
  doc.setFont('Helvetica', 'normal');
  doc.text(company.cuit || "", 112, startY + 21);

  // Dirección Row (No overlapping labels & seamless Provincia width)
  doc.setFont('Helvetica', 'bold');
  doc.text("Dirección:", 12, startY + 32);
  doc.setFont('Helvetica', 'normal');
  const splitDir = doc.splitTextToSize(company.address || "", 44);
  doc.text(splitDir, 33, startY + 32);

  doc.setFont('Helvetica', 'bold');
  doc.text("Localidad:", 79, startY + 32);
  doc.setFont('Helvetica', 'normal');
  doc.text(company.city || "", 96, startY + 32);

  doc.setFont('Helvetica', 'bold');
  doc.text("CP:", 126, startY + 32);
  doc.setFont('Helvetica', 'normal');
  doc.text(company.zip_code || "", 136, startY + 32);

  doc.setFont('Helvetica', 'bold');
  doc.text("Provincia:", 149, startY + 32);
  doc.setFont('Helvetica', 'normal');
  doc.text(company.state || "", 169, startY + 32);

  // Apellido y Nombre Row (Fixed startY + 45 for 'del Trabajador:')
  doc.setFont('Helvetica', 'bold');
  doc.text("Apellido y Nombre", 12, startY + 41);
  doc.text("del Trabajador:", 12, startY + 45);
  doc.setFont('Helvetica', 'normal');
  doc.text(employee.name || "", 47, startY + 43);

  doc.setFont('Helvetica', 'bold');
  doc.text("D.N.I N°:", 112, startY + 43);
  doc.setFont('Helvetica', 'normal');
  doc.text(employee.dni_cuil || "", 132, startY + 43);

  // Headers for Job and EPP
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  const briefJobText = "Breve descripción del/lospuestos/s de trabajo en el/los cual/es se desempeña el trabajador:";
  const splitBriefJob = doc.splitTextToSize(briefJobText, 54);
  doc.text(splitBriefJob, 12, startY + 51);

  const eppListText = "Elementos de Protección Personal necesarios para el trabajador, según el/los puesto/s de trabajo:";
  const splitEppList = doc.splitTextToSize(eppListText, 120);
  doc.text(splitEppList, 70, startY + 51);

  // Description Values
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7);
  const jobVal = employee.job_description || employee.job_title || "";
  const splitJobVal = doc.splitTextToSize(jobVal, 54);
  doc.text(splitJobVal, 12, startY + 63);

  const eppVal = employee.required_epps || "";
  const splitEppVal = doc.splitTextToSize(eppVal, 120);
  doc.text(splitEppVal, 70, startY + 63);

  // ─── MAIN ITEMS TABLE ────────────────────────────────────────────────────────
  
  // Headers match columns: N°, Description (blank header), TIPO/MODELO, MARCA, POSEE CERTIFICACION, CANTIDAD, FECHA, FIRMA
  const tableHeaders = [
    [
      'N°',
      'DETALLE DE ELEMENTO', // Blank header or description header
      'TIPO/MODELO',
      'MARCA',
      'POSEE CERTIFICACIÓN (SI/NO)',
      'CANTIDAD',
      'FECHA DE ENTREGA',
      'FIRMA DEL TRABAJADOR'
    ]
  ];

  const tableRows = deliveries.map((d, idx) => {
    const certText = (d.epp_item as any)?.certification_body
      ? `${(d.epp_item as any)?.certified || '-'} (${(d.epp_item as any).certification_body})`
      : ((d.epp_item as any)?.certified || '-');

    return [
      (idx + 1).toString(),
      [d.epp_item?.name || 'Elemento', d.worker_observations && `Observación del trabajador: ${d.worker_observations}`].filter(Boolean).join('\n'),
      (d.epp_item as any)?.type_model || '',
      (d.epp_item as any)?.brand || '',
      certText,
      d.quantity.toString(),
      displayDate(d.delivery_date),
      '' // Firma column holds empty space to render the preloaded canvas signature
    ];
  });

  autoTable(doc, {
    startY: startY + 87, // Place table immediately below the metadata box (85mm tall + startY + 2mm padding)
    head: tableHeaders,
    body: tableRows,
    theme: 'grid',
    styles: {
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      textColor: [0, 0, 0],
      fontSize: 7.5,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
      lineWidth: 0.2,
      lineColor: [0, 0, 0],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 40 },
      2: { cellWidth: 25 },
      3: { cellWidth: 20 },
      4: { cellWidth: 32, halign: 'center' },
      5: { cellWidth: 15, halign: 'center' },
      6: { cellWidth: 23, halign: 'center' },
      7: { cellWidth: 25, halign: 'center', minCellHeight: 14 } // Height to fit hand-written signature
    },
    margin: { left: 10, right: 10 },
    didDrawCell: function (data: any) {
      if (data.column.index === 7 && data.cell.section === 'body') {
        const delivery = deliveries[data.row.index];
        const sigBase64 = sigMap.get(delivery.id);
        if (sigBase64) {
          const cell = data.cell;
          const padding = 1.5;
          doc.addImage(
            sigBase64,
            'PNG',
            cell.x + padding,
            cell.y + padding,
            cell.width - (padding * 2),
            cell.height - (padding * 2)
          );
        }
      }
    }
  });

  // ─── SECURITY & VERIFICATION FOOTER (RES. SRT 299/11) ──────────────────────
  const firstSignedDelivery = deliveries.find((d) => d.status === 'firmado' || d.hash_sha256);
  const targetDeliveryId = firstSignedDelivery?.id || deliveries[0]?.id || employee.id;
  
  const appDomain = (import.meta.env.VITE_APP_URL as string) || (typeof window !== 'undefined' ? window.location.origin : 'https://www.ifsinrem.site');
  const verifyUrl = `${appDomain}/verificar-constancia/${targetDeliveryId}`;

  try {
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 120 });
    const qrY = 262;
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.3);
    doc.rect(10, qrY, 190, 24);

    doc.addImage(qrDataUrl, 'PNG', 172, qrY + 1.5, 21, 21);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(5, 150, 105);
    doc.text("VALIDACIÓN DE AUTENTICIDAD DIGITAL — RESOLUCIÓN SRT N° 299/2011", 13, qrY + 6);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(60, 60, 60);
    doc.text(`Registro de entrega de EPP con firma electrónica y huella de integridad SHA-256.`, 13, qrY + 11);
    
    const hashDisplay = firstSignedDelivery?.hash_sha256 || 'sin huella registrada';
    doc.text(`Hash SHA-256: ${hashDisplay}`, 13, qrY + 16);
    doc.text(`Escanear el código QR para verificar trazabilidad pública e integridad en tiempo real.`, 13, qrY + 21);
  } catch (err) {
    console.error("Error drawing QR code in PDF:", err);
  }

  return doc;
}

export async function generateForm299PDF(
  companyInfo: { name: string; cuit: string | null },
  employeeInfo: Employee,
  deliveries: EPPDelivery[],
  signatureUrls?: Record<string, string>
): Promise<void> {
  const doc = await buildForm299PDF(companyInfo, employeeInfo, deliveries, signatureUrls);
  doc.save(`Formulario_299_${employeeInfo.name.replace(/\s+/g, '_')}.pdf`);
}

// Service to fetch verification details for the public Verification Page (/verificar-constancia/:id)
// Goes through the verify-delivery Edge Function, which returns a minimal
// disclosure payload and a short-lived signed URL for the signature image.
export async function getDeliveryVerification(deliveryId: string) {
  const { data, error } = await supabase.functions.invoke('verify-delivery', {
    body: { id: deliveryId },
  });

  if (error) {
    console.error("Error fetching delivery verification:", error);
    return null;
  }

  const delivery = data?.delivery;
  if (!delivery) return null;

  return {
    delivery,
    allDeliveries: [delivery],
    signature_url: data?.signature_url || null,
  };
}
