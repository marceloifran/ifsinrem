import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Camera, ImagePlus, Truck } from "lucide-react";
import { toast } from "sonner";
import { Loading } from "@/components/app/Loading";
import { AppThemeToggle, Field, Rise, Status, Stepper, TwoLines, useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import type { Transfer, TransferItem, ExceptionType } from "@/types/inventory";
import { getTransferByTrackingCode, processTransferReception } from "@/services/transferService";
import {
  buildReceivedItemsPayload,
  detectReceptionExceptions,
  hasQuantityDifferences,
  inferExceptionType,
  type ReceptionExceptionPayload,
} from "@/lib/reception";
import { useOperationalTransfers, useInvalidateOperationalData } from "@/hooks/useOperationalData";
import { cn } from "@/lib/utils";
import { isDraft } from "@/components/transfers/transferStatus";
import { QRCameraScanner } from "@/components/QRCameraScanner";

export default function MobileReception() {
  const { trackingCode: paramCode } = useParams<{ trackingCode?: string }>();
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const tx = useTx();
  const companyId = profile?.company_id;

  const [inputCode, setInputCode] = useState(paramCode || "");
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const { data: pendingTransfers = [], isLoading: loadingPending } = useOperationalTransfers(companyId, "en_transito");
  const refreshOperationalData = useInvalidateOperationalData(companyId);
  const [isSearching, setIsSearching] = useState(false);
  // Con el código en el enlace se espera el envío, sin mostrar antes la pantalla de búsqueda.
  const [openingLink, setOpeningLink] = useState(!!paramCode);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Reception state
  const [receivedQuantities, setReceivedQuantities] = useState<Record<string, number>>({});
  const [exceptions, setExceptions] = useState<ReceptionExceptionPayload[]>([]);

  // Incident Modal
  const [selectedIncidentItem, setSelectedIncidentItem] = useState<TransferItem | null>(null);
  const [incidentType, setIncidentType] = useState<ExceptionType>("faltante");
  const [incidentActualQty, setIncidentActualQty] = useState<number>(0);
  const [incidentNotes, setIncidentNotes] = useState("");
  const [incidentPhoto, setIncidentPhoto] = useState<File | null>(null);
  const [incidentPhotoPreview, setIncidentPhotoPreview] = useState<string | null>(null);
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receptionComplete, setReceptionComplete] = useState(false);
  const [receptionHasDifferences, setReceptionHasDifferences] = useState(false);

  useEffect(() => {
    if (!incidentPhoto) {
      setIncidentPhotoPreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(incidentPhoto);
    setIncidentPhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [incidentPhoto]);

  // Load transfer by code
  const searchTransfer = async (codeToSearch: string) => {
    if (!codeToSearch.trim()) {
      toast.error("Ingresa un código de transferencia.");
      return;
    }

    setIsSearching(true);
    try {
      const data = await getTransferByTrackingCode(codeToSearch.trim());
      if (!data) {
        toast.error(`No se encontró la transferencia "${codeToSearch}".`);
        setTransfer(null);
      } else {
        if (isDraft(data)) {
          toast.error(tx("Este envío todavía no se despachó.", "This shipment has not been dispatched yet."));
          setTransfer(null);
          return;
        }
        setTransfer(data);
        // Inicializar cantidades recibidas con las despachadas por defecto
        const initialQty: Record<string, number> = {};
        data.items?.forEach((it) => {
          initialQty[it.item_id] = it.dispatched_qty;
        });
        setReceivedQuantities(initialQty);
        setExceptions([]);
        setReceptionComplete(data.status === "recibida" || data.status === "recibida_con_diferencias");
        setReceptionHasDifferences(data.status === "recibida_con_diferencias");
      }
    } catch (err: any) {
      console.error("Error al buscar transferencia:", err);
      toast.error("Error al buscar la transferencia.");
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (paramCode) {
      setOpeningLink(true);
      searchTransfer(paramCode).finally(() => setOpeningLink(false));
    }
  }, [paramCode]);

  const handleSetAllConform = () => {
    if (!transfer?.items) return;
    const allOk: Record<string, number> = {};
    transfer.items.forEach((it) => {
      allOk[it.item_id] = it.dispatched_qty;
    });
    setReceivedQuantities(allOk);
    setExceptions([]);
    toast.success("Todas las cantidades ajustadas al 100% de lo despachado.");
  };

  const openIncidentModal = (item: TransferItem) => {
    setSelectedIncidentItem(item);
    const actualQty = receivedQuantities[item.item_id] ?? item.dispatched_qty;
    setIncidentActualQty(actualQty);
    setIncidentType(inferExceptionType(item.dispatched_qty, actualQty));
    setIncidentNotes("");
    setIncidentPhoto(exceptions.find((exception) => exception.itemId === item.item_id)?.photoFile || null);
    setIsIncidentModalOpen(true);
  };

  const handleSaveIncident = () => {
    if (!selectedIncidentItem) return;

    // Actualizar cantidad en estado principal
    setReceivedQuantities((prev) => ({
      ...prev,
      [selectedIncidentItem.item_id]: incidentActualQty,
    }));

    // Agregar o actualizar en la lista de excepciones
    setExceptions((prev) => {
      const filtered = prev.filter((e) => e.itemId !== selectedIncidentItem.item_id);
      return [
        ...filtered,
        {
          itemId: selectedIncidentItem.item_id,
          exceptionType: incidentType,
          declaredQty: selectedIncidentItem.dispatched_qty,
          actualQty: incidentActualQty,
          photoFile: incidentPhoto || undefined,
          notes: incidentNotes.trim() || undefined,
        },
      ];
    });

    toast.info(`Incidencia registrada para "${selectedIncidentItem.item_name}".`);
    setIsIncidentModalOpen(false);
  };

  const handleConfirmReception = async () => {
    if (!transfer) return;

    const receivedItemsPayload = buildReceivedItemsPayload(transfer.items, receivedQuantities);

    // Detectar automáticamente diferencias si el usuario modificó cantidades sin abrir el modal de incidencias
    const autoExceptions = detectReceptionExceptions(receivedItemsPayload, exceptions);

    setIsSubmitting(true);
    try {
      const result = await processTransferReception({
        transferId: transfer.id,
        trackingCode: transfer.tracking_code,
        companyId: transfer.company_id,
        destinationLocationId: transfer.destination_location_id,
        receiverUserId: user?.id,
        receivedItems: receivedItemsPayload,
        exceptions: autoExceptions,
      });

      setReceptionComplete(true);
      setReceptionHasDifferences(result.hasExceptions);
      await refreshOperationalData();
      if (result.hasExceptions) {
        toast.warning(tx("Recibida con diferencias. Quedó anotada para revisar.", "Received with differences. Saved for review."));
      } else {
        toast.success("¡Recepción confirmada al 100%! El stock físico ha sido acreditado.");
      }
    } catch (err: any) {
      console.error("Error al procesar recepción:", err);
      toast.error(err.message || "Error al registrar la recepción.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const startOver = () => {
    setTransfer(null);
    setInputCode("");
    setReceptionComplete(false);
    setReceptionHasDifferences(false);
  };

  const withDifferences = Boolean(transfer) && (exceptions.length > 0 || hasQuantityDifferences(transfer.items, receivedQuantities));
  const receivedUnits = transfer?.items?.reduce(
    (sum, it) => sum + (transfer.status === "recibida" || transfer.status === "recibida_con_diferencias" ? it.received_qty ?? it.dispatched_qty : receivedQuantities[it.item_id] ?? it.dispatched_qty),
    0,
  ) ?? 0;
  const missing = (declared: number, actual: number) => {
    const gap = actual - declared;
    if (gap === 0) return tx("Coincide", "Matches");
    if (gap < 0) return gap === -1 ? tx("Falta 1", "1 missing") : tx(`Faltan ${-gap}`, `${-gap} missing`);
    return gap === 1 ? tx("Sobra 1", "1 extra") : tx(`Sobran ${gap}`, `${gap} extra`);
  };

  return (
    <div className="min-h-screen bg-landing-paper text-landing-ink">
      <header className="sticky top-0 z-30 mx-auto flex max-w-xl items-center justify-between bg-landing-paper px-2 py-2">
        <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={tx("Volver a transferencias", "Back to transfers")} onClick={() => navigate("/transferencias")}>
          <ArrowLeft className="!h-5 !w-5" aria-hidden="true" />
        </Button>
        <span className="font-semibold">{tx("Recepción", "Reception")}</span>
        <AppThemeToggle />
      </header>

      <main className="mx-auto flex min-h-[calc(100dvh-60px)] max-w-xl flex-col gap-6 px-5 pb-6 pt-3">
        {openingLink || (!transfer && loadingPending) ? (
          <Loading />
        ) : !transfer ? (
          <Rise className="flex flex-1 flex-col gap-7">
            <div className="flex flex-col gap-3">
              <h1 className="text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.05em]">{tx("Escaneá el remito", "Scan the waybill")}</h1>
              <p className="text-[17px] text-landing-soft">{tx("Apuntá al QR o escribí el código del envío.", "Point at the QR code or type the shipment code.")}</p>
            </div>
            <Button size="lg" onClick={() => setIsScannerOpen(true)}>
              <Camera className="!h-5 !w-5" aria-hidden="true" />
              {tx("Abrir la cámara", "Open the camera")}
            </Button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchTransfer(inputCode);
              }}
              className="flex flex-col gap-2"
            >
              <Label htmlFor="codigo">{tx("Código del envío", "Shipment code")}</Label>
              <div className="flex gap-2">
                <Input id="codigo" placeholder="TRF-20261229-4821" value={inputCode} onChange={(e) => setInputCode(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
                <Button type="submit" variant="outline" className="h-[46px]" disabled={isSearching}>
                  {isSearching ? tx("Buscando", "Searching") : tx("Abrir", "Open")}
                </Button>
              </div>
            </form>

            {pendingTransfers.length > 0 && (
              <section>
                <h2 className="pb-3 text-[22px] font-semibold tracking-[-0.035em]">{tx("En camino", "On the way")}</h2>
                <ul className="border-t border-landing-line">
                  {pendingTransfers.map((pending) => (
                    <li key={pending.id} className="border-b border-landing-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => {
                          setInputCode(pending.tracking_code);
                          searchTransfer(pending.tracking_code);
                        }}
                        className="flex w-full items-center justify-between gap-3 py-4 text-left"
                      >
                        <TwoLines
                          title={tx(`${pending.origin_location_name} a ${pending.destination_location_name}`, `${pending.origin_location_name} to ${pending.destination_location_name}`)}
                          sub={pending.tracking_code}
                          className="text-[17px]"
                        />
                        <ArrowRight className="h-[18px] w-[18px] shrink-0 text-landing-muted" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </Rise>
        ) : receptionComplete ? (
          <Rise className="flex flex-1 flex-col justify-between gap-8">
            <div className="flex flex-col gap-4">
              <Status kind={receptionHasDifferences ? "warn" : "ok"} className="text-[17px]">
                {receptionHasDifferences ? tx("Recibida con diferencias", "Received with differences") : tx("Recepción conforme", "Received in full")}
              </Status>
              <h1 className="text-balance text-[48px] font-semibold leading-[1.02] tracking-[-0.05em]">
                {receivedUnits === 1 ? tx("Ingresó 1 unidad", "1 unit received") : tx(`Ingresaron ${receivedUnits} unidades`, `${receivedUnits} units received`)}
              </h1>
              <p className="text-[17px] text-landing-soft">
                {receptionHasDifferences
                  ? tx(`El stock de ${transfer.destination_location_name} se actualizó y la diferencia quedó anotada para revisar.`, `Stock at ${transfer.destination_location_name} is updated and the difference was logged for review.`)
                  : tx(`El stock de ${transfer.destination_location_name} ya está actualizado.`, `Stock at ${transfer.destination_location_name} is up to date.`)}
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <Button size="lg" onClick={() => navigate("/transferencias")}>{tx("Ver transferencias", "View transfers")}</Button>
              <Button variant="outline" onClick={startOver}>{tx("Recibir otro envío", "Receive another shipment")}</Button>
            </div>
          </Rise>
        ) : (
          <Rise className="flex flex-1 flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <h1 className="text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.05em]">{tx("Contá lo que llegó", "Count what arrived")}</h1>
              <p className="text-[15px] text-landing-muted">
                {[transfer.tracking_code, transfer.remito_number && tx(`remito ${transfer.remito_number}`, `waybill ${transfer.remito_number}`), transfer.transport_carrier, transfer.transport_vehicle_plate].filter(Boolean).join(", ")}
              </p>
            </div>

            <div className="flex flex-col gap-3.5 rounded-[22px] bg-landing-stage p-5">
              <div aria-hidden="true" className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-full bg-landing-ink" />
                <span className="h-0.5 flex-1 bg-landing-ink" />
                <span className="grid h-[34px] w-[34px] place-items-center rounded-[11px] bg-landing-ink text-landing-paper"><Truck className="h-[17px] w-[17px]" /></span>
              </div>
              <div className="flex justify-between gap-4 font-medium">
                <span>{transfer.origin_location_name}</span>
                <span className="text-right">{transfer.destination_location_name}</span>
              </div>
            </div>

            <ul>
              {transfer.items?.map((item) => {
                const received = receivedQuantities[item.item_id] ?? item.dispatched_qty;
                const logged = exceptions.find((e) => e.itemId === item.item_id);
                const matches = received === item.dispatched_qty;
                return (
                  <li key={item.id} className="flex flex-col gap-3 border-t border-landing-line py-[18px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="text-lg font-semibold tracking-[-0.025em]">{item.item_name}</h2>
                      <span className="shrink-0 text-sm text-landing-muted">{tx(`Salieron ${item.dispatched_qty}`, `${item.dispatched_qty} sent`)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <Stepper large label={tx(`Llegaron, ${item.item_name}`, `Received, ${item.item_name}`)} value={received} onChange={(value) => setReceivedQuantities((prev) => ({ ...prev, [item.item_id]: value }))} />
                      <span aria-live="polite" className={cn("text-right text-[15px] font-medium", matches && !logged ? "text-landing-green" : "text-landing-warn")}>
                        {matches && logged ? tx("Con novedad", "Issue logged") : missing(item.dispatched_qty, received)}
                      </span>
                    </div>
                    <button type="button" onClick={() => openIncidentModal(item)} className="min-h-11 self-start text-[15px] underline underline-offset-4">
                      {logged ? tx("Editar lo anotado", "Edit the note") : tx("Reportar daño o diferencia", "Report damage or a difference")}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-auto flex flex-col gap-2.5 pt-2">
              {withDifferences ? (
                <Button variant="outline" onClick={handleSetAllConform}>{tx("Llegó todo, volver a lo despachado", "Everything arrived, reset counts")}</Button>
              ) : (
                <Button variant="outline" onClick={() => setIsScannerOpen(true)}><Camera aria-hidden="true" />{tx("Escanear otro remito", "Scan another waybill")}</Button>
              )}
              <Button size="lg" onClick={handleConfirmReception} disabled={isSubmitting}>
                {isSubmitting ? tx("Guardando", "Saving") : withDifferences ? tx("Confirmar con diferencias", "Confirm with differences") : tx("Confirmar recepción", "Confirm reception")}
              </Button>
            </div>
          </Rise>
        )}
      </main>

      <Dialog open={isIncidentModalOpen} onOpenChange={setIsIncidentModalOpen}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{tx("¿Qué pasó?", "What happened?")}</DialogTitle>
            <DialogDescription>
              {selectedIncidentItem && tx(`${selectedIncidentItem.item_name}, salieron ${selectedIncidentItem.dispatched_qty}`, `${selectedIncidentItem.item_name}, ${selectedIncidentItem.dispatched_qty} sent`)}
            </DialogDescription>
          </DialogHeader>

          {selectedIncidentItem && (
            <div className="flex flex-col gap-5">
              <Field label={tx("Tipo de diferencia", "Type of difference")} htmlFor="inc-type">
                <Select value={incidentType} onValueChange={(v: ExceptionType) => setIncidentType(v)}>
                  <SelectTrigger id="inc-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="faltante">{tx("Llegó de menos", "Fewer than sent")}</SelectItem>
                    <SelectItem value="sobrante">{tx("Llegó de más", "More than sent")}</SelectItem>
                    <SelectItem value="dano">{tx("Material dañado", "Damaged material")}</SelectItem>
                    <SelectItem value="producto_incorrecto">{tx("Producto incorrecto", "Wrong product")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span>{incidentType === "dano" ? tx("Llegaron en buen estado", "Received in good condition") : tx("Llegaron", "Received")}</span>
                  <Stepper large label={tx("Cantidad recibida", "Quantity received")} value={incidentActualQty} onChange={setIncidentActualQty} />
                </div>
                <span aria-live="polite" className={cn("text-[15px] font-medium", incidentActualQty === selectedIncidentItem.dispatched_qty ? "text-landing-green" : "text-landing-warn")}>
                  {missing(selectedIncidentItem.dispatched_qty, incidentActualQty)}
                </span>
              </div>

              <Field label={tx("Detalle", "Details")} htmlFor="inc-notes">
                <Textarea id="inc-notes" rows={3} placeholder={tx("Ej: la caja vino abierta", "E.g. the box was open")} value={incidentNotes} onChange={(e) => setIncidentNotes(e.target.value)} />
              </Field>

              {incidentPhotoPreview ? (
                <div className="flex items-center gap-4">
                  <img src={incidentPhotoPreview} alt={tx("Foto de la diferencia", "Photo of the difference")} className="h-24 w-24 rounded-2xl object-cover" />
                  <div className="flex min-w-0 flex-col items-start gap-1">
                    <p className="max-w-full truncate text-[15px]">{incidentPhoto?.name}</p>
                    <Button type="button" variant="outline" size="sm" onClick={() => setIncidentPhoto(null)}>{tx("Quitar foto", "Remove photo")}</Button>
                  </div>
                </div>
              ) : (
                <label className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-landing-edge bg-landing-stage p-4 focus-within:outline focus-within:outline-2 focus-within:outline-landing-ink">
                  <ImagePlus className="h-[22px] w-[22px]" aria-hidden="true" />
                  <span className="text-[15px] font-medium">{tx("Sacar una foto", "Take a photo")}</span>
                  <span className="text-[13px] text-landing-muted">{tx("Opcional, hasta 5 MB", "Optional, up to 5 MB")}</span>
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                        toast.error(tx("La imagen tiene que ser JPG, PNG o WebP.", "The image must be JPG, PNG or WebP."));
                        event.target.value = "";
                        return;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        toast.error(tx("La imagen tiene que pesar menos de 5 MB.", "The image must be under 5 MB."));
                        event.target.value = "";
                        return;
                      }
                      setIncidentPhoto(file);
                    }}
                  />
                </label>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsIncidentModalOpen(false)}>{tx("Cancelar", "Cancel")}</Button>
                <Button type="button" onClick={handleSaveIncident}>{tx("Guardar diferencia", "Save difference")}</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <QRCameraScanner
        open={isScannerOpen}
        onOpenChange={setIsScannerOpen}
        onScanSuccess={(scannedCode) => {
          setInputCode(scannedCode);
          searchTransfer(scannedCode);
        }}
      />
    </div>
  );
}
