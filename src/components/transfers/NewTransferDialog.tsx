import { useState, useEffect } from "react";
import { Plus, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { Loading } from "@/components/app/Loading";
import { BigNumber, DialogSplit, Field, IconButton, splitDialog, Stepper, useTx } from "@/components/app/kit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Location, InventoryItem, LocationStock } from "@/types/inventory";
import { getLocations } from "@/services/locationService";
import { getInventoryItems, getLocationStock } from "@/services/inventoryService";
import { createAndDispatchTransfer } from "@/services/transferService";

interface NewTransferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  userId?: string;
  onTransferCreated: (transfer: any) => void;
}

interface TransferItemRow {
  itemId: string;
  quantity: number;
}

export function NewTransferDialog({
  open,
  onOpenChange,
  companyId,
  userId,
  onTransferCreated,
}: NewTransferDialogProps) {
  const tx = useTx();
  const [locations, setLocations] = useState<Location[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [stock, setStock] = useState<LocationStock[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);

  // Form Fields
  const [originLocationId, setOriginLocationId] = useState<string>("");
  const [destinationLocationId, setDestinationLocationId] = useState<string>("");
  const [carrier, setCarrier] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [remitoNumber, setRemitoNumber] = useState("");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<TransferItemRow[]>([
    { itemId: "", quantity: 1 },
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // La ventana aparece recién con las sedes, los ítems y el stock de todas las sedes.
  useEffect(() => {
    if (!open || !companyId) return;
    let active = true;

    const loadFormData = async () => {
      try {
        const [locs, cat, allStock] = await Promise.all([
          getLocations(companyId),
          getInventoryItems(companyId),
          getLocationStock(companyId),
        ]);
        if (!active) return;
        setLocations(locs);
        setInventoryItems(cat.filter((item) => item.status !== "inactivo"));
        setStock(allStock);

        if (locs.length > 0) {
          const defaultOrigin = locs.find((l) => l.is_default) || locs[0];
          setOriginLocationId(defaultOrigin.id);
          if (locs.length > 1) {
            const defaultDest = locs.find((l) => l.id !== defaultOrigin.id);
            if (defaultDest) setDestinationLocationId(defaultDest.id);
          }
        }
      } catch (err) {
        console.error("Error al cargar datos del formulario de transferencia:", err);
      } finally {
        if (active) setIsLoadingData(false);
      }
    };

    loadFormData();
    return () => {
      active = false;
      setIsLoadingData(true);
    };
  }, [open, companyId]);

  const getAvailableStock = (itemId: string): number => {
    if (!itemId) return 0;
    const stockRow = stock.find((s) => s.location_id === originLocationId && s.item_id === itemId);
    return stockRow?.quantity || 0;
  };

  const handleAddItemRow = () => {
    setItems((prev) => [...prev, { itemId: "", quantity: 1 }]);
  };

  const handleRemoveItemRow = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: keyof TransferItemRow, value: any) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleSubmit = async (dispatchImmediately: boolean) => {
    if (!originLocationId || !destinationLocationId) {
      toast.error("Debes seleccionar una ubicación de origen y otra de destino.");
      return;
    }

    if (originLocationId === destinationLocationId) {
      toast.error("El origen y el destino no pueden ser la misma sede.");
      return;
    }

    const validItems = items.filter((i) => i.itemId && i.quantity > 0);
    if (validItems.length === 0) {
      toast.error("Agrega al menos un ítem con cantidad válida.");
      return;
    }

    // Check if origin has enough stock if dispatching immediately
    if (dispatchImmediately) {
      for (const item of validItems) {
        const available = getAvailableStock(item.itemId);
        const itemObj = inventoryItems.find((i) => i.id === item.itemId);
        const requested = validItems.filter((other) => other.itemId === item.itemId).reduce((sum, other) => sum + other.quantity, 0);
        if (requested > available) {
          toast.error(`De "${itemObj?.name}" hay ${available} en origen y querés despachar ${requested}. Ajustá la cantidad o guardalo como borrador.`);
          return;
        }
      }
    }

    setIsSubmitting(true);
    try {
      const createdTransfer = await createAndDispatchTransfer({
        companyId,
        originLocationId,
        destinationLocationId,
        senderUserId: userId,
        transportCarrier: carrier.trim() || undefined,
        transportVehiclePlate: vehiclePlate.trim().toUpperCase() || undefined,
        transportDriverName: driverName.trim() || undefined,
        remitoNumber: remitoNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        items: validItems,
        dispatchImmediately,
      });

      toast.success(
        dispatchImmediately
          ? `Transferencia ${createdTransfer.tracking_code} despachada e iniciada en tránsito.`
          : `Borrador de transferencia ${createdTransfer.tracking_code} guardado.`
      );

      onTransferCreated(createdTransfer);
      onOpenChange(false);
    } catch (err: any) {
      console.error("Error al despachar transferencia:", err);
      toast.error(err.message || "Error al crear la transferencia.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const originName = locations.find((l) => l.id === originLocationId)?.name;
  const destinationName = locations.find((l) => l.id === destinationLocationId)?.name;
  const totalUnits = items.reduce((sum, item) => sum + (item.itemId ? item.quantity : 0), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(splitDialog, "max-w-[980px]")}>
        {open && isLoadingData ? (
          <>
            <DialogTitle className="sr-only">{tx("Nuevo despacho", "New dispatch")}</DialogTitle>
            <DialogDescription className="sr-only">{tx("Preparando el formulario.", "Preparing the form.")}</DialogDescription>
            <Loading className="min-h-[420px]" />
          </>
        ) : (
          <DialogSplit
            aside={
              <>
                <div className="flex flex-col gap-4 text-xl font-semibold tracking-[-0.03em]">
                  <span>{originName || tx("Origen", "Origin")}</span>
                  <div aria-hidden="true" className="relative ml-4 h-[110px] border-l-2 border-landing-ink">
                    <span className="absolute -left-[18px] top-[38px] grid h-[34px] w-[34px] place-items-center rounded-[11px] bg-landing-ink text-landing-paper"><Truck className="h-[17px] w-[17px]" /></span>
                  </div>
                  <span>{destinationName || tx("Destino", "Destination")}</span>
                </div>
                <div className="border-t border-landing-edge pt-5">
                  <BigNumber value={totalUnits} unit={totalUnits === 1 ? tx("unidad", "unit") : tx("unidades", "units")} className="text-[64px] sm:text-[72px]" />
                </div>
                <p className={cn("text-[15px]", totalUnits ? "text-landing-soft" : "text-landing-warn")}>
                  {totalUnits ? tx(`Al despachar se descuentan de ${originName || "origen"}.`, `Dispatching deducts them from ${originName || "the origin"}.`) : tx("Elegí al menos un ítem.", "Pick at least one item.")}
                </p>
              </>
            }
          >
            <DialogHeader>
              <DialogTitle>{tx("Nuevo despacho", "New dispatch")}</DialogTitle>
              <DialogDescription>{tx("Elegí el recorrido y lo que viaja. El remito sale con su QR.", "Choose the route and what travels. The waybill comes with its QR code.")}</DialogDescription>
            </DialogHeader>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={tx("Sale de", "Leaves from")} htmlFor="trf-origin">
                  <Select value={originLocationId} onValueChange={setOriginLocationId}>
                    <SelectTrigger id="trf-origin"><SelectValue placeholder={tx("Elegí una sede", "Choose a site")} /></SelectTrigger>
                    <SelectContent>{locations.map((loc) => <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field label={tx("Llega a", "Arrives at")} htmlFor="trf-destination">
                  <Select value={destinationLocationId} onValueChange={setDestinationLocationId}>
                    <SelectTrigger id="trf-destination"><SelectValue placeholder={tx("Elegí una sede", "Choose a site")} /></SelectTrigger>
                    <SelectContent>
                      {locations.filter((loc) => loc.id !== originLocationId).map((loc) => <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 border-b border-landing-line pb-2">
                  <h3 className="font-semibold">{tx("Qué se envía", "What is being sent")}</h3>
                  <Button type="button" variant="ghost" size="sm" onClick={handleAddItemRow}><Plus aria-hidden="true" /> {tx("Agregar ítem", "Add item")}</Button>
                </div>
                {items.map((row, idx) => {
                  const available = getAvailableStock(row.itemId);
                  const short = Boolean(row.itemId) && row.quantity > available;
                  return (
                    <div key={idx} className="flex flex-wrap items-center justify-between gap-3 border-b border-landing-line py-3.5 last:border-b-0">
                      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
                        <Select value={row.itemId} onValueChange={(value) => handleItemChange(idx, "itemId", value)}>
                          <SelectTrigger aria-label={tx(`Ítem ${idx + 1}`, `Item ${idx + 1}`)}><SelectValue placeholder={tx("Elegí un ítem", "Choose an item")} /></SelectTrigger>
                          <SelectContent>{inventoryItems.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
                        </Select>
                        {row.itemId && (
                          <span className={cn("text-sm", short ? "text-landing-warn" : "text-landing-muted")}>
                            {short ? tx(`Hay ${available} en origen`, `Only ${available} at the origin`) : tx(`${available} disponibles`, `${available} available`)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Stepper min={1} value={row.quantity} onChange={(value) => handleItemChange(idx, "quantity", value)} label={tx(`Cantidad del ítem ${idx + 1}`, `Quantity of item ${idx + 1}`)} />
                        {items.length > 1 && <IconButton label={tx("Quitar ítem", "Remove item")} icon={X} onClick={() => handleRemoveItemRow(idx)} />}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-5 sm:grid-cols-3">
                <Field label={tx("Remito físico", "Paper waybill")} htmlFor="trf-remito">
                  <Input id="trf-remito" placeholder="R-0001-00249" value={remitoNumber} onChange={(e) => setRemitoNumber(e.target.value)} />
                </Field>
                <Field label={tx("Transportista", "Carrier")} htmlFor="trf-carrier">
                  <Input id="trf-carrier" placeholder="Expreso Norte" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
                </Field>
                <Field label={tx("Patente", "Plate")} htmlFor="trf-plate">
                  <Input id="trf-plate" placeholder="AF 123 CD" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} />
                </Field>
              </div>
              <Field label={tx("Notas", "Notes")} htmlFor="trf-notes">
                <Input id="trf-notes" placeholder={tx("Ej: entregar en mano al capataz", "E.g. hand it to the foreman")} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>

              <DialogFooter className="sm:flex-wrap">
                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>{tx("Cancelar", "Cancel")}</Button>
                <Button type="button" variant="outline" onClick={() => handleSubmit(false)} disabled={isSubmitting}>{tx("Guardar borrador", "Save draft")}</Button>
                <Button type="button" onClick={() => handleSubmit(true)} disabled={isSubmitting}>
                  <Truck aria-hidden="true" /> {isSubmitting ? tx("Despachando", "Dispatching") : tx("Despachar", "Dispatch")}
                </Button>
              </DialogFooter>
          </DialogSplit>
        )}
      </DialogContent>
    </Dialog>
  );
}
