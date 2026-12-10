import type { TransferItem, ExceptionType } from "@/types/inventory";

export interface ReceivedItemPayload {
  itemId: string;
  dispatchedQty: number;
  receivedQty: number;
  differenceNotes?: string;
}

export interface ReceptionExceptionPayload {
  itemId: string;
  exceptionType: ExceptionType;
  declaredQty: number;
  actualQty: number;
  photoUrl?: string;
  photoFile?: File;
  notes?: string;
}

/**
 * Builds the received-items payload for processTransferReception from the
 * physical count entered by the receiver. Missing counts default to the
 * dispatched quantity (assumed conforme).
 */
export function buildReceivedItemsPayload(
  items: TransferItem[] | undefined,
  receivedQuantities: Record<string, number>,
): ReceivedItemPayload[] {
  return (items || []).map((it) => {
    const recQty = receivedQuantities[it.item_id] ?? it.dispatched_qty;
    return {
      itemId: it.item_id,
      dispatchedQty: it.dispatched_qty,
      receivedQty: recQty,
      differenceNotes:
        recQty !== it.dispatched_qty
          ? `Declarado en mano: ${recQty} de ${it.dispatched_qty}`
          : undefined,
    };
  });
}

/**
 * Merges user-logged exceptions with auto-detected quantity differences so
 * every mismatch is reported exactly once.
 */
export function detectReceptionExceptions(
  receivedItems: ReceivedItemPayload[],
  loggedExceptions: ReceptionExceptionPayload[],
): ReceptionExceptionPayload[] {
  const merged = [...loggedExceptions];
  receivedItems.forEach((it) => {
    if (
      it.receivedQty !== it.dispatchedQty &&
      !merged.some((e) => e.itemId === it.itemId)
    ) {
      merged.push({
        itemId: it.itemId,
        exceptionType: it.receivedQty < it.dispatchedQty ? "faltante" : "sobrante",
        declaredQty: it.dispatchedQty,
        actualQty: it.receivedQty,
        notes: "Discrepancia detectada en conteo rápido de recepción.",
      });
    }
  });
  return merged;
}

/** True when any item count differs from what was dispatched. */
export function hasQuantityDifferences(
  items: TransferItem[] | undefined,
  receivedQuantities: Record<string, number>,
): boolean {
  return (items || []).some(
    (item) =>
      (receivedQuantities[item.item_id] ?? item.dispatched_qty) !==
      item.dispatched_qty,
  );
}

/**
 * Infers the most likely exception type for an item based on the counted
 * quantity vs. the dispatched quantity.
 */
export function inferExceptionType(
  dispatchedQty: number,
  actualQty: number,
): ExceptionType {
  if (actualQty < dispatchedQty) return "faltante";
  if (actualQty > dispatchedQty) return "sobrante";
  return "dano";
}
