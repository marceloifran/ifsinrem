import { useState, useEffect } from "react";
import { Loading, preloadImage } from "@/components/app/Loading";
import { useNavigate } from "react-router-dom";
import { MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { DialogSplit, splitDialog, Status, useShortDate, useTx } from "@/components/app/kit";
import { exceptionItemName, hasDifferences, isDraft, isInTransit, needsReview } from "@/components/transfers/transferStatus";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Transfer, TransferException } from "@/types/inventory";
import {
  TRANSFER_STATUS_CONFIG,
  dispatchDraftTransfer,
  generateTransferQR,
  getTransferEvidenceUrl,
  resolveTransferExceptions,
} from "@/services/transferService";

interface TransferDetailDialogProps {
  transfer: Transfer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh?: () => void;
}

export function TransferDetailDialog({
  transfer,
  open,
  onOpenChange,
  onRefresh,
}: TransferDetailDialogProps) {
  const navigate = useNavigate();
  const tx = useTx();
  const shortDate = useShortDate();
  const [resolving, setResolving] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  // Envío que ya tiene listos el QR y las fotos: recién ahí se muestra la ventana.
  const [readyTransfer, setReadyTransfer] = useState<Transfer | null>(null);

  useEffect(() => {
    if (!open || !transfer) return;

    let active = true;
    const loadEvidence = async () => {
      const entries = await Promise.all(
        (transfer.exceptions || [])
          .filter((exception) => exception.photo_evidence_url)
          .map(async (exception) => [
            exception.id,
            await getTransferEvidenceUrl(exception.photo_evidence_url!),
          ] as const),
      );
      await Promise.all(entries.map(([, url]) => preloadImage(url)));
      return Object.fromEntries(entries);
    };

    Promise.all([
      generateTransferQR(transfer.qr_token || transfer.tracking_code).catch((error) => {
        console.error("Error al generar el QR de la transferencia:", error);
        return "";
      }),
      loadEvidence().catch((error) => {
        console.error("Error al cargar las imágenes de evidencia de la transferencia:", error);
        toast.error("No se pudieron cargar las imágenes de evidencia.");
        return {};
      }),
    ]).then(([qr, evidence]) => {
      if (!active) return;
      setQrDataUrl(qr);
      setEvidenceUrls(evidence);
      setReadyTransfer(transfer);
    });

    return () => {
      active = false;
    };
  }, [open, transfer]);

  if (!transfer) return null;

  const statusCfg = TRANSFER_STATUS_CONFIG[transfer.status] || TRANSFER_STATUS_CONFIG.borrador;
  const receptionUrl = `${window.location.origin}/recepcion/${transfer.tracking_code}`;

  const handleCopyReceptionLink = () => {
    navigator.clipboard.writeText(receptionUrl);
    toast.success("Enlace copiado.");
  };

  const handleShareWhatsApp = () => {
    const text = encodeURI(
      `*Transferencia ifsinrem:* ${transfer.tracking_code}\n` +
      `De: ${transfer.origin_location_name}\n` +
      `Hacia: ${transfer.destination_location_name}\n` +
      `Estado: ${statusCfg.label}\n\n` +
      `Abrir el remito y recibir desde el celular:\n${receptionUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  const received = transfer.status.startsWith("recibida");
  const dispatched = received || isInTransit(transfer);
  const differs = hasDifferences(transfer);
  const steps = [
    { label: tx("Creada", "Created"), date: shortDate(transfer.created_at), done: true },
    { label: tx("Despachada", "Dispatched"), date: shortDate(transfer.dispatched_at) || tx("Pendiente", "Pending"), done: dispatched },
    { label: tx("Recibida", "Received"), date: shortDate(transfer.received_at) || tx("En espera", "Waiting"), done: received },
  ];
  const summary = [
    transfer.tracking_code,
    transfer.remito_number && tx(`Remito ${transfer.remito_number}`, `Waybill ${transfer.remito_number}`),
    [transfer.transport_carrier, transfer.transport_vehicle_plate].filter(Boolean).join(", "),
    transfer.sender_user_name && tx(`Lo despachó ${transfer.sender_user_name}`, `Sent by ${transfer.sender_user_name}`),
    transfer.receiver_user_name && tx(`Lo recibió ${transfer.receiver_user_name}`, `Received by ${transfer.receiver_user_name}`),
  ].filter(Boolean).join(". ");
  const exceptionTitle = (exception: TransferException) => {
    const amount = Math.abs(exception.difference);
    const item = exceptionItemName(transfer, exception);
    switch (exception.exception_type) {
      case "faltante": return tx(`${amount === 1 ? "Falta" : "Faltan"} ${amount}: ${item}`, `${amount} missing: ${item}`);
      case "sobrante": return tx(`${amount === 1 ? "Sobra" : "Sobran"} ${amount}: ${item}`, `${amount} extra: ${item}`);
      case "dano": return tx(`Llegó dañado: ${item}`, `Arrived damaged: ${item}`);
      case "producto_incorrecto": return tx(`Producto incorrecto: ${item}`, `Wrong product: ${item}`);
      default: return tx("Transferencia demorada", "Delayed transfer");
    }
  };

  const handleDispatch = async () => {
    setDispatching(true);
    try {
      await dispatchDraftTransfer(transfer);
      toast.success(tx("Despachada. El stock ya salió del origen.", "Dispatched. Stock has left the origin."));
      onRefresh?.();
      onOpenChange(false);
    } catch (error) {
      console.error("Error al despachar el borrador:", error);
      toast.error(error instanceof Error ? error.message : tx("No pudimos despacharla.", "We could not dispatch it."));
    } finally {
      setDispatching(false);
    }
  };

  const handleResolve = async () => {
    setResolving(true);
    try {
      await resolveTransferExceptions(transfer.id);
      toast.success(tx("Diferencia marcada como revisada.", "Difference marked as reviewed."));
      onRefresh?.();
      onOpenChange(false);
    } catch (error) {
      console.error("Error al revisar la diferencia:", error);
      toast.error(tx("No pudimos marcarla como revisada. Puede que tu rol no tenga permiso.", "We could not mark it as reviewed. Your role may not allow it."));
    } finally {
      setResolving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(splitDialog, "max-w-[980px]")}>
        {open && readyTransfer !== transfer ? (
          <>
            <DialogTitle className="sr-only">{transfer.tracking_code}</DialogTitle>
            <DialogDescription className="sr-only">{tx("Abriendo el envío.", "Opening the shipment.")}</DialogDescription>
            <Loading className="min-h-[420px]" />
          </>
        ) : (
          <DialogSplit
            aside={
              <>
                {qrDataUrl && <img src={qrDataUrl} alt={tx("QR para recibir este envío", "QR code to receive this shipment")} className="h-[210px] w-[210px] self-center rounded-[20px] bg-white p-3" />}
                <div className="flex flex-col gap-1.5">
                  <p className="text-xl font-semibold tracking-[-0.03em]">
                    {received ? tx(`Recibida el ${shortDate(transfer.received_at)}`, `Received ${shortDate(transfer.received_at)}`) : tx("Recibí con el celular", "Receive with your phone")}
                  </p>
                  <p className="text-[15px] text-landing-soft">
                    {received ? tx("El QR abre este comprobante.", "The QR code opens this record.") : isDraft(transfer) ? tx("El QR sirve recién cuando la despaches.", "The QR code works once you dispatch it.") : tx("Escaneá el QR en destino y contá lo que llegó.", "Scan the code at the destination and count what arrived.")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={handleCopyReceptionLink}><Share2 aria-hidden="true" /> {tx("Copiar enlace", "Copy link")}</Button>
                  <Button size="sm" variant="outline" onClick={handleShareWhatsApp}><MessageCircle aria-hidden="true" /> WhatsApp</Button>
                </div>
              </>
            }
          >
            <DialogHeader>
              <DialogTitle>{tx(`${transfer.origin_location_name} a ${transfer.destination_location_name}`, `${transfer.origin_location_name} to ${transfer.destination_location_name}`)}</DialogTitle>
              <DialogDescription>{summary}.</DialogDescription>
            </DialogHeader>

            <ol className="flex gap-1.5">
              {steps.map((step, i) => (
                <li key={step.label} className="flex flex-1 flex-col gap-1">
                  <span aria-hidden="true" className={cn("mb-1.5 h-1.5 rounded-[3px]", !step.done ? "bg-landing-line" : i === 2 && differs ? "bg-landing-warn" : i === 2 ? "bg-landing-green" : "bg-landing-ink")} />
                  <span className="text-[15px] font-medium">{step.label}</span>
                  <span className="text-sm text-landing-muted">{step.date}</span>
                </li>
              ))}
            </ol>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{tx("Ítem", "Item")}</TableHead>
                  <TableHead>{tx("Salió", "Sent")}</TableHead>
                  <TableHead>{tx("Llegó", "Arrived")}</TableHead>
                  <TableHead><span className="sr-only">{tx("Estado", "Status")}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transfer.items?.map((item) => {
                  const counted = item.received_qty !== null && item.received_qty !== undefined;
                  const gap = counted ? item.received_qty! - item.dispatched_qty : 0;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.item_name}</TableCell>
                      <TableCell>{isDraft(transfer) ? item.requested_qty : item.dispatched_qty}</TableCell>
                      <TableCell className={cn(counted && "font-semibold", gap !== 0 && "text-landing-warn", !counted && "text-landing-muted")}>{counted ? item.received_qty : tx("Sin contar", "Not counted")}</TableCell>
                      <TableCell className="text-right">
                        {counted ? (
                          gap === 0 && item.status !== "danado" ? (
                            <Status kind="ok">{tx("Conforme", "Correct")}</Status>
                          ) : (
                            <Status kind="warn">
                              {item.status === "danado" ? tx("Dañado", "Damaged") : gap < 0 ? tx(`${gap === -1 ? "Falta" : "Faltan"} ${-gap}`, `${-gap} missing`) : tx(`${gap === 1 ? "Sobra" : "Sobran"} ${gap}`, `${gap} extra`)}
                            </Status>
                          )
                        ) : dispatched ? (
                          <Status kind="moving">{tx("En tránsito", "In transit")}</Status>
                        ) : (
                          <Status kind="off">{tx("Sin despachar", "Not sent")}</Status>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {transfer.notes && <p className="text-[15px] text-landing-soft">{tx("Notas:", "Notes:")} {transfer.notes}</p>}

            {transfer.exceptions?.map((exception) => (
              <div key={exception.id} className="flex flex-col gap-2 border-t border-landing-line pt-4">
                <p className="font-semibold text-landing-warn">{exceptionTitle(exception)}</p>
                {exception.notes && <p className="text-[15px] text-landing-soft">“{exception.notes}”</p>}
                {exception.reported_by_name && <p className="text-sm text-landing-muted">{tx("Lo anotó", "Logged by")} {exception.reported_by_name}</p>}
                {exception.photo_evidence_url && evidenceUrls[exception.id] && (
                  <a href={evidenceUrls[exception.id]} target="_blank" rel="noreferrer" className="mt-1 self-start">
                    <img src={evidenceUrls[exception.id]} alt={tx(`Foto: ${exceptionTitle(exception)}`, `Photo: ${exceptionTitle(exception)}`)} className="max-h-52 max-w-full rounded-2xl object-contain" />
                  </a>
                )}
              </div>
            ))}

            <DialogFooter className="mt-auto">
              <Button variant="outline" onClick={() => onOpenChange(false)}>{tx("Cerrar", "Close")}</Button>
              {needsReview(transfer) ? (
                <Button onClick={handleResolve} disabled={resolving}>{resolving ? tx("Guardando", "Saving") : tx("Marcar como revisada", "Mark as reviewed")}</Button>
              ) : isInTransit(transfer) ? (
                <Button
                  onClick={() => {
                    onOpenChange(false);
                    navigate(`/recepcion/${transfer.tracking_code}`);
                  }}
                >
                  {tx("Abrir recepción", "Open reception")}
                </Button>
              ) : isDraft(transfer) ? (
                <Button onClick={handleDispatch} disabled={dispatching}>{dispatching ? tx("Despachando", "Dispatching") : tx("Despachar", "Dispatch")}</Button>
              ) : null}
            </DialogFooter>
          </DialogSplit>
        )}
      </DialogContent>
    </Dialog>
  );
}
