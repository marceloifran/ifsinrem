import { Status, useTx } from "@/components/app/kit";
import type { Transfer, TransferException } from "@/types/inventory";

type StatusSource = Pick<Transfer, "status" | "has_exceptions" | "exceptions">;

export const isInTransit = (transfer: Pick<Transfer, "status">) => transfer.status === "en_transito" || transfer.status === "despachada";
export const isDraft = (transfer: Pick<Transfer, "status">) => transfer.status === "borrador" || transfer.status === "preparada";
export const hasDifferences = (transfer: StatusSource) => transfer.status === "recibida_con_diferencias" || Boolean(transfer.has_exceptions);
export const needsReview = (transfer: StatusSource) => (transfer.exceptions ?? []).some((exception) => !exception.resolved);

export const routeState = (transfer: StatusSource) =>
  hasDifferences(transfer) ? "warn" : transfer.status === "recibida" ? "ok" : isInTransit(transfer) ? "moving" : "draft";

export function TransferStatusLabel({ transfer }: { transfer: StatusSource }) {
  const tx = useTx();
  if (hasDifferences(transfer)) return <Status kind="warn">{tx("Con diferencias", "With differences")}</Status>;
  switch (transfer.status) {
    case "recibida": return <Status kind="ok">{tx("Recibida", "Received")}</Status>;
    case "en_transito":
    case "despachada": return <Status kind="moving">{tx("En tránsito", "In transit")}</Status>;
    case "preparada": return <Status kind="wait">{tx("Lista para salir", "Ready to ship")}</Status>;
    case "rechazada": return <Status kind="warn">{tx("Rechazada", "Rejected")}</Status>;
    case "cancelada": return <Status kind="off">{tx("Cancelada", "Cancelled")}</Status>;
    default: return <Status kind="off">{tx("Borrador", "Draft")}</Status>;
  }
}

/** Las diferencias de un envío llegan sin nombre: se toma del ítem. */
export const exceptionItemName = (transfer: Pick<Transfer, "items">, exception: TransferException) =>
  exception.item_name || transfer.items?.find((item) => item.item_id === exception.item_id)?.item_name || "";
