import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/telemetry";
import { 
  Transfer, 
  TransferItem, 
  TransferStatus, 
  TransferException, 
  ExceptionType 
} from "@/types/inventory";
import QRCode from "qrcode";
import { getProfileNames } from "./profileService";

const TRANSFER_EVIDENCE_BUCKET = "transfer-evidence";
const MAX_TRANSFER_EVIDENCE_SIZE = 5 * 1024 * 1024;
const TRANSFER_EVIDENCE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function uploadTransferEvidence(file: File, companyId: string, transferId: string): Promise<string> {
  const extension = TRANSFER_EVIDENCE_TYPES[file.type];
  if (!extension) {
    throw new Error("La evidencia debe ser una imagen JPG, PNG o WebP.");
  }
  if (!file.size || file.size > MAX_TRANSFER_EVIDENCE_SIZE) {
    throw new Error("La imagen debe pesar menos de 5 MB.");
  }

  const storagePath = `${companyId}/${transferId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(TRANSFER_EVIDENCE_BUCKET)
    .upload(storagePath, file, { contentType: file.type, upsert: false });

  if (error) throw new Error(`No se pudo subir la imagen de evidencia: ${error.message}`);
  return storagePath;
}

export async function getTransferEvidenceUrl(storagePath: string): Promise<string> {
  if (/^https?:\/\//i.test(storagePath)) return storagePath;

  const { data, error } = await supabase.storage
    .from(TRANSFER_EVIDENCE_BUCKET)
    .createSignedUrl(storagePath, 60 * 60);

  if (error) throw new Error(`No se pudo abrir la imagen de evidencia: ${error.message}`);
  return data.signedUrl;
}

async function removeTransferEvidence(storagePath: string): Promise<void> {
  const { error } = await supabase.storage.from(TRANSFER_EVIDENCE_BUCKET).remove([storagePath]);
  if (error) console.error("No se pudo limpiar la imagen después de un error al guardar la incidencia:", error);
}

export const TRANSFER_STATUS_CONFIG: Record<TransferStatus, { label: string; badgeColor: string; step: number }> = {
  borrador: { 
    label: "Borrador", 
    badgeColor: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    step: 1 
  },
  preparada: { 
    label: "Preparada para Despacho", 
    badgeColor: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    step: 2 
  },
  despachada: { 
    label: "Despachada", 
    badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    step: 3 
  },
  en_transito: { 
    label: "En Tránsito", 
    badgeColor: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    step: 3 
  },
  recibida: { 
    label: "Recibida Conforme", 
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    step: 4 
  },
  recibida_con_diferencias: { 
    label: "Recibida con Diferencias", 
    badgeColor: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    step: 4 
  },
  rechazada: { 
    label: "Rechazada en Destino", 
    badgeColor: "bg-red-500/10 text-red-400 border-red-500/20",
    step: 0 
  },
  cancelada: { 
    label: "Cancelada", 
    badgeColor: "bg-slate-500/10 text-slate-500 border-slate-500/20",
    step: 0 
  },
};

const TRACKING_SUFFIX_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O/1/I/L

/**
 * Genera un código de seguimiento único para la transferencia.
 * Sufijo de 8 caracteres alfanuméricos (~2^41 combinaciones) para que no
 * sea enumerable por fuerza bruta en el endpoint público de recepción.
 */
export function generateTrackingCode(): string {
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => TRACKING_SUFFIX_ALPHABET[b % TRACKING_SUFFIX_ALPHABET.length]).join("");
  return `TRF-${dateStr}-${suffix}`;
}

/**
 * Genera un código QR como DataURL base64 para imprimir en el remito o escanear con el móvil
 */
export async function generateTransferQR(trackingCode: string): Promise<string> {
  const receptionUrl = `${window.location.origin}/recepcion/${trackingCode}`;
  try {
    return await QRCode.toDataURL(receptionUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#090d16",
        light: "#ffffff",
      },
    });
  } catch (err) {
    console.error("Error al generar QR de transferencia:", err);
    return "";
  }
}

/**
 * Obtiene todas las transferencias de la empresa con filtros opcionales
 */
export async function getTransfers(companyId: string, statusFilter?: TransferStatus): Promise<Transfer[]> {
  if (!companyId) return [];

  let query = (supabase as any)
    .from("transfers")
    .select(`
      *,
      origin:origin_location_id (name),
      destination:destination_location_id (name),
      transfer_items (
        id, item_id, requested_qty, dispatched_qty, received_qty, status, difference_notes,
        inventory_items:item_id (name, code, type, unit)
      ),
      transfer_exceptions (
        id, item_id, exception_type, declared_qty, actual_qty, difference, photo_evidence_url, notes, resolved
      )
    `)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (statusFilter) {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Error al obtener transferencias:", error);
    return [];
  }

  const profileNames = await getProfileNames((data || []).flatMap((row: any) => [
    row.sender_user_id,
    row.receiver_user_id,
  ]));

  return (data || []).map((row: any) => {
    const items: TransferItem[] = (row.transfer_items || []).map((ti: any) => ({
      id: ti.id,
      transfer_id: row.id,
      item_id: ti.item_id,
      item_name: ti.inventory_items?.name || "Ítem",
      item_code: ti.inventory_items?.code || undefined,
      item_type: ti.inventory_items?.type || "consumible",
      unit: ti.inventory_items?.unit || "unidad",
      requested_qty: ti.requested_qty,
      dispatched_qty: ti.dispatched_qty,
      received_qty: ti.received_qty,
      status: ti.status,
      difference_notes: ti.difference_notes,
    }));

    const exceptions: TransferException[] = (row.transfer_exceptions || []).map((ex: any) => ({
      id: ex.id,
      transfer_id: row.id,
      item_id: ex.item_id,
      exception_type: ex.exception_type,
      declared_qty: ex.declared_qty,
      actual_qty: ex.actual_qty,
      difference: ex.difference,
      photo_evidence_url: ex.photo_evidence_url,
      notes: ex.notes,
      resolved: ex.resolved,
      created_at: ex.created_at,
    }));

    const totalDispatched = items.reduce((acc, i) => acc + (i.dispatched_qty || 0), 0);
    const totalReceived = items.reduce((acc, i) => acc + (i.received_qty || 0), 0);

    return {
      id: row.id,
      tracking_code: row.tracking_code,
      company_id: row.company_id,
      origin_location_id: row.origin_location_id,
      origin_location_name: row.origin?.name || "Origen",
      destination_location_id: row.destination_location_id,
      destination_location_name: row.destination?.name || "Destino",
      status: row.status,
      sender_user_id: row.sender_user_id,
      sender_user_name: profileNames.get(row.sender_user_id) || undefined,
      receiver_user_id: row.receiver_user_id,
      receiver_user_name: profileNames.get(row.receiver_user_id) || undefined,
      transport_carrier: row.transport_carrier,
      transport_vehicle_plate: row.transport_vehicle_plate,
      transport_driver_name: row.transport_driver_name,
      notes: row.notes,
      remito_number: row.remito_number,
      qr_token: row.qr_token,
      dispatched_at: row.dispatched_at,
      received_at: row.received_at,
      items,
      exceptions,
      items_count: items.length,
      total_units_dispatched: totalDispatched,
      total_units_received: totalReceived,
      has_exceptions: exceptions.length > 0 || row.status === "recibida_con_diferencias",
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });
}

type RpcTransferPayload = {
  transfer: any;
  items: any[];
  exceptions: any[];
};

function mapRpcTransferPayload(data: RpcTransferPayload | null): Transfer | null {
  if (!data?.transfer) return null;
  const t = data.transfer;

  const items: TransferItem[] = (data.items || []).map((ti: any) => ({
    id: ti.id,
    transfer_id: t.id,
    item_id: ti.item_id,
    item_name: ti.item?.name || "Ítem",
    item_code: ti.item?.code || undefined,
    item_type: ti.item?.type || "consumible",
    unit: ti.item?.unit || "unidad",
    requested_qty: ti.requested_qty,
    dispatched_qty: ti.dispatched_qty,
    received_qty: ti.received_qty,
    status: ti.status,
    difference_notes: ti.difference_notes,
  }));

  const exceptions: TransferException[] = (data.exceptions || []).map((ex: any) => ({
    id: ex.id,
    transfer_id: t.id,
    item_id: ex.item_id,
    exception_type: ex.exception_type,
    declared_qty: ex.declared_qty,
    actual_qty: ex.actual_qty,
    difference: ex.difference,
    photo_evidence_url: ex.photo_evidence_url,
    notes: ex.notes,
    resolved: ex.resolved,
    created_at: ex.created_at,
  }));

  const totalDispatched = items.reduce((acc, i) => acc + (i.dispatched_qty || 0), 0);
  const totalReceived = items.reduce((acc, i) => acc + (i.received_qty || 0), 0);

  return {
    id: t.id,
    tracking_code: t.tracking_code,
    company_id: t.company_id,
    origin_location_id: t.origin_location_id,
    origin_location_name: t.origin?.name || "Origen",
    destination_location_id: t.destination_location_id,
    destination_location_name: t.destination?.name || "Destino",
    status: t.status,
    sender_user_id: t.sender_user_id,
    receiver_user_id: t.receiver_user_id,
    transport_carrier: t.transport_carrier,
    transport_vehicle_plate: t.transport_vehicle_plate,
    transport_driver_name: t.transport_driver_name,
    notes: t.notes,
    remito_number: t.remito_number,
    qr_token: t.qr_token,
    dispatched_at: t.dispatched_at,
    received_at: t.received_at,
    items,
    exceptions,
    items_count: items.length,
    total_units_dispatched: totalDispatched,
    total_units_received: totalReceived,
    has_exceptions: exceptions.length > 0 || t.status === "recibida_con_diferencias",
    created_at: t.created_at,
    updated_at: t.updated_at,
  };
}

/**
 * Obtiene una transferencia por su tracking code o qr_token (recepción mobile).
 * Uses the get_transfer_by_code RPC which returns a minimal public payload.
 */
export async function getTransferByTrackingCode(trackingCode: string): Promise<Transfer | null> {
  const cleanCode = trackingCode.trim();
  if (!cleanCode) return null;

  const { data, error } = await (supabase as any).rpc("get_transfer_by_code", {
    p_code: cleanCode,
  });

  if (error) {
    console.error(`Error al buscar transferencia ${cleanCode}:`, error);
    return null;
  }

  return mapRpcTransferPayload(data as RpcTransferPayload | null);
}

/**
 * Crea una nueva transferencia con sus ítems asociados y descuenta el stock de origen
 */
export async function createAndDispatchTransfer(params: {
  companyId: string;
  originLocationId: string;
  destinationLocationId: string;
  senderUserId?: string;
  transportCarrier?: string;
  transportVehiclePlate?: string;
  transportDriverName?: string;
  notes?: string;
  remitoNumber?: string;
  items: Array<{ itemId: string; quantity: number }>;
  dispatchImmediately?: boolean;
}): Promise<Transfer> {
  const {
    companyId,
    originLocationId,
    destinationLocationId,
    senderUserId,
    transportCarrier,
    transportVehiclePlate,
    transportDriverName,
    notes,
    remitoNumber,
    items,
    dispatchImmediately = true,
  } = params;

  if (!items || items.length === 0) {
    throw new Error("Debe incluir al menos un ítem en la transferencia.");
  }

  if (originLocationId === destinationLocationId) {
    throw new Error("La ubicación de origen y destino no pueden ser la misma.");
  }

  const trackingCode = generateTrackingCode();

  // Atomic RPC: creates the transfer + items, decrements origin stock and
  // writes the movements log in a single transaction (rolls back on error).
  const { data: transferId, error: rpcError } = await (supabase as any).rpc("dispatch_transfer", {
    p_company_id: companyId,
    p_origin_location_id: originLocationId,
    p_destination_location_id: destinationLocationId,
    p_tracking_code: trackingCode,
    p_items: items.map((it) => ({ item_id: it.itemId, quantity: it.quantity })),
    p_transport_carrier: transportCarrier || null,
    p_transport_vehicle_plate: transportVehiclePlate || null,
    p_transport_driver_name: transportDriverName || null,
    p_notes: notes || null,
    p_remito_number: remitoNumber || null,
    p_dispatch_immediately: dispatchImmediately,
    p_sender_user_id: senderUserId || null,
  });

  if (rpcError || !transferId) {
    throw new Error(`Error al crear transferencia: ${rpcError?.message || "sin respuesta del servidor"}`);
  }

  const created = await getTransferByTrackingCode(trackingCode);
  if (!created) {
    throw new Error("La transferencia fue creada pero no pudo recuperarse.");
  }
  trackEvent(companyId, "transfer_dispatched", {
    items: items.length,
    immediate: dispatchImmediately,
  });
  return created;
}

/** Despacha un borrador: descuenta el stock de origen y lo pone en camino. */
export async function dispatchDraftTransfer(transfer: Pick<Transfer, "id" | "company_id">): Promise<void> {
  const { error } = await (supabase as any).rpc("dispatch_draft_transfer", { p_transfer_id: transfer.id });
  if (error) throw new Error(error.message);
  trackEvent(transfer.company_id, "transfer_dispatched", { from_draft: true });
}

/**
 * Procesa la recepción física mobile-first de una transferencia
 */
export async function processTransferReception(params: {
  transferId: string;
  trackingCode: string;
  companyId: string;
  destinationLocationId: string;
  receiverUserId?: string;
  receivedItems: Array<{
    itemId: string;
    dispatchedQty: number;
    receivedQty: number;
    differenceNotes?: string;
  }>;
  exceptions: Array<{
    itemId: string;
    exceptionType: ExceptionType;
    declaredQty: number;
    actualQty: number;
    photoUrl?: string;
    photoFile?: File;
    notes?: string;
  }>;
}): Promise<{ status: TransferStatus; hasExceptions: boolean }> {
  const {
    transferId,
    trackingCode,
    companyId,
    destinationLocationId,
    receiverUserId,
    receivedItems,
    exceptions,
  } = params;

  const hasDifferences = exceptions.length > 0 || receivedItems.some((i) => i.receivedQty !== i.dispatchedQty);
  const finalStatus: TransferStatus = hasDifferences ? "recibida_con_diferencias" : "recibida";
  const receivedAt = new Date().toISOString();
  const evidencePaths: Array<string | undefined> = [];

  try {
    for (const exception of exceptions) {
      evidencePaths.push(
        exception.photoFile
          ? await uploadTransferEvidence(exception.photoFile, companyId, transferId)
          : undefined,
      );
    }
  } catch (error) {
    await Promise.all(evidencePaths.filter((path): path is string => !!path).map(removeTransferEvidence));
    throw error;
  }

  // Atomic RPC: updates transfer status, item receipts, destination stock,
  // movements log and exceptions in a single transaction.
  const { data: rpcResult, error: rpcError } = await (supabase as any).rpc("receive_transfer", {
    p_transfer_id: transferId,
    p_received_items: receivedItems.map((i) => ({
      item_id: i.itemId,
      dispatched_qty: i.dispatchedQty,
      received_qty: i.receivedQty,
      difference_notes: i.differenceNotes || null,
    })),
    p_exceptions: exceptions.map((ex, index) => ({
      item_id: ex.itemId,
      exception_type: ex.exceptionType,
      declared_qty: ex.declaredQty,
      actual_qty: ex.actualQty,
      photo_evidence_url: evidencePaths[index] || ex.photoUrl || null,
      notes: ex.notes || null,
    })),
    p_receiver_user_id: receiverUserId || null,
  });

  if (rpcError) {
    await Promise.all(evidencePaths.filter((path): path is string => !!path).map(removeTransferEvidence));
    throw new Error(`Error al confirmar la recepción: ${rpcError.message}`);
  }

  trackEvent(companyId, "transfer_received", {
    items: receivedItems.length,
    has_exceptions: exceptions.length > 0,
  });
  if (exceptions.length > 0) {
    trackEvent(companyId, "transfer_exception_reported", { count: exceptions.length });
  }

  return {
    status: (rpcResult?.status as TransferStatus) || finalStatus,
    hasExceptions: rpcResult?.has_exceptions ?? hasDifferences,
  };
}

/**
 * Obtiene todas las excepciones operativas no resueltas de la empresa
 */
export async function getActiveExceptions(companyId: string): Promise<TransferException[]> {
  if (!companyId) return [];

  const { data, error } = await (supabase as any)
    .from("transfer_exceptions")
    .select(`
      *,
      transfers:transfer_id (tracking_code, origin_location_id, destination_location_id),
      inventory_items:item_id (name, code, unit)
    `)
    .eq("company_id", companyId)
    .eq("resolved", false)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error al obtener excepciones:", error);
    return [];
  }

  const profileNames = await getProfileNames((data || []).map((row: any) => row.reported_by));

  return (data || []).map((row: any) => ({
    id: row.id,
    transfer_id: row.transfer_id,
    item_id: row.item_id,
    item_name: row.inventory_items?.name || "Ítem",
    exception_type: row.exception_type,
    declared_qty: row.declared_qty,
    actual_qty: row.actual_qty,
    difference: row.difference,
    photo_evidence_url: row.photo_evidence_url,
    notes: row.notes,
    reported_by: row.reported_by,
    reported_by_name: profileNames.get(row.reported_by) || undefined,
    resolved: row.resolved,
    created_at: row.created_at,
  }));
}

/** Marca como revisadas las diferencias pendientes de un envío. */
export async function resolveTransferExceptions(transferId: string): Promise<void> {
  const { data, error } = await (supabase as any)
    .from("transfer_exceptions")
    .update({ resolved: true, resolved_at: new Date().toISOString() })
    .eq("transfer_id", transferId)
    .eq("resolved", false)
    .select("id");

  if (error) throw error;
  if (!data?.length) throw new Error("No tenés permisos para revisar esta diferencia.");
}
