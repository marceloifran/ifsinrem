import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil, Plus, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import { Bar, EmptyState, Field, IconButton, LoadingRows, Page, PageHeader, Rise, SearchField, useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Location, LocationType } from "@/types/inventory";
import {
  createLocation,
  updateLocation,
  deleteLocation,
  LOCATION_TYPE_LABELS,
} from "@/services/locationService";
import {
  useOperationalLocations,
  useOperationalStock,
  useInvalidateOperationalData,
} from "@/hooks/useOperationalData";
import { checkRolePermission } from "@/services/permissionService";

export default function Locations() {
  const navigate = useNavigate();
  const { profile, isAdmin } = useAuth();
  const { language } = useLanguage();
  const tx = useTx();
  const companyId = profile?.company_id;

  const getLocationTypeLabel = (type: LocationType) => {
    if (language === "en") {
      const enLabels: Record<LocationType, string> = {
        central: "Headquarters",
        deposito: "Warehouse",
        planta: "Plant",
        obra: "Job Site",
        panol: "Toolroom",
        sucursal: "Branch",
        sector: "Sector",
      };
      return enLabels[type] || type;
    }
    return LOCATION_TYPE_LABELS[type]?.label || type;
  };

  const { data: locations = [], isLoading: loadingLocations } = useOperationalLocations(companyId);
  const { data: allStock = [], isLoading: loadingStock } = useOperationalStock(companyId);
  const isLoading = loadingLocations || loadingStock;
  const refreshOperationalData = useInvalidateOperationalData(companyId);
  const stockCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const stock of allStock) {
      counts[stock.location_id] = (counts[stock.location_id] || 0) + (stock.quantity || 0);
    }
    return counts;
  }, [allStock]);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [deleteConfirmLocation, setDeleteConfirmLocation] = useState<Location | null>(null);

  // Form State
  const [formName, setFormName] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formType, setFormType] = useState<LocationType>("deposito");
  const [formAddress, setFormAddress] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectiveRole = profile?.role || (isAdmin ? "admin" : "supervisor");
  const canManageLocations = isAdmin || profile?.role === "owner" || profile?.role === "admin" || checkRolePermission(effectiveRole, "manage_locations", companyId);

  const openCreateModal = () => {
    setEditingLocation(null);
    setFormName("");
    setFormCode(`UB-${Math.floor(10 + Math.random() * 90)}`);
    setFormType("deposito");
    setFormAddress("");
    setFormCity("");
    setFormNotes("");
    setIsModalOpen(true);
  };

  const openEditModal = (loc: Location) => {
    setEditingLocation(loc);
    setFormName(loc.name);
    setFormCode(loc.code || "");
    setFormType(loc.type);
    setFormAddress(loc.address || "");
    setFormCity(loc.city || "");
    setFormNotes(loc.notes || "");
    setIsModalOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    if (!formName.trim()) {
      toast.error("El nombre de la ubicación es obligatorio.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingLocation) {
        await updateLocation(editingLocation.id, {
          name: formName.trim(),
          code: formCode.trim() || undefined,
          type: formType,
          address: formAddress.trim() || undefined,
          city: formCity.trim() || undefined,
          notes: formNotes.trim() || undefined,
        });
        toast.success("Ubicación actualizada correctamente.");
      } else {
        await createLocation({
          company_id: companyId,
          name: formName.trim(),
          code: formCode.trim() || undefined,
          type: formType,
          address: formAddress.trim() || undefined,
          city: formCity.trim() || undefined,
          notes: formNotes.trim() || undefined,
          status: "activo",
          is_default: locations.length === 0,
        });
        toast.success("Nueva ubicación creada exitosamente.");
      }

      setIsModalOpen(false);
      refreshOperationalData();
    } catch (err: any) {
      console.error("Error al guardar ubicación:", err);
      toast.error(err.message || "Error al guardar ubicación.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteLocation = async () => {
    if (!deleteConfirmLocation) return;
    try {
      await deleteLocation(deleteConfirmLocation.id);
      toast.success("Ubicación eliminada.");
      setDeleteConfirmLocation(null);
      refreshOperationalData();
    } catch (err: any) {
      console.error("Error al eliminar ubicación:", err);
      toast.error(err.message || "No se pudo eliminar la ubicación.");
    }
  };

  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      const matchesSearch = 
        loc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (loc.code && loc.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (loc.address && loc.address.toLowerCase().includes(searchQuery.toLowerCase()));
      
      const matchesType = typeFilter === "all" || loc.type === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [locations, searchQuery, typeFilter]);

  const totalUnits = Object.values(stockCounts).reduce((acc, qty) => acc + qty, 0);
  const maxUnits = Math.max(1, ...Object.values(stockCounts));
  const typeOptions = Object.keys(LOCATION_TYPE_LABELS) as LocationType[];

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={
            isLoading || locations.length === 0
              ? tx("Ubicaciones", "Locations")
              : tx(
                  `${totalUnits} ${totalUnits === 1 ? "unidad" : "unidades"} en ${locations.length} ${locations.length === 1 ? "sede" : "sedes"}`,
                  `${totalUnits} ${totalUnits === 1 ? "unit" : "units"} in ${locations.length} ${locations.length === 1 ? "site" : "sites"}`,
                )
          }
          description={tx("Depósitos, plantas, obras y pañoles, con el stock que tiene cada uno.", "Warehouses, plants, job sites and toolrooms, with the stock each one holds.")}
          actions={
            <>
              <Button variant="outline" onClick={() => navigate("/transferencias")}>
                <Truck aria-hidden="true" /> {tx("Transferencias", "Transfers")}
              </Button>
              {canManageLocations && (
                <Button onClick={openCreateModal}>
                  <Plus aria-hidden="true" /> {tx("Nueva ubicación", "New location")}
                </Button>
              )}
            </>
          }
        />

        {isLoading ? (
          <LoadingRows />
        ) : locations.length === 0 ? (
          <EmptyState
            title={tx("Cargá tu primera ubicación", "Add your first location")}
            description={tx("Puede ser un depósito, una planta, una obra o un pañol. Cada una lleva su propio stock.", "A warehouse, plant, job site or toolroom. Each one keeps its own stock.")}
            action={canManageLocations && <Button onClick={openCreateModal}><Plus aria-hidden="true" /> {tx("Nueva ubicación", "New location")}</Button>}
          />
        ) : (
          <Rise delay={0.08} className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
              <SearchField value={searchQuery} onChange={setSearchQuery} placeholder={tx("Buscar por nombre, código o dirección", "Search by name, code or address")} />
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger aria-label={tx("Filtrar por tipo", "Filter by type")} className="w-full sm:w-[230px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tx("Todos los tipos", "All types")}</SelectItem>
                  {typeOptions.map((type) => <SelectItem key={type} value={type}>{getLocationTypeLabel(type)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {filteredLocations.length === 0 ? (
              <EmptyState
                title={tx("Ninguna ubicación coincide", "No location matches")}
                description={tx("Probá con otro nombre o cambiá el tipo.", "Try another name or change the type.")}
                action={<Button variant="outline" onClick={() => { setSearchQuery(""); setTypeFilter("all"); }}>{tx("Ver todas", "Show all")}</Button>}
              />
            ) : (
              <ul className="mt-5 border-t border-landing-line">
                {filteredLocations.map((loc) => {
                  const units = stockCounts[loc.id] || 0;
                  return (
                    <li key={loc.id} className="grid items-center gap-x-12 gap-y-5 border-b border-landing-line py-7 last:border-b-0 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)_auto]">
                      <div className="flex min-w-0 flex-col gap-2">
                        <h2 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.04em]">{loc.name}</h2>
                        {(loc.address || loc.city) && <p className="text-[15px] text-landing-soft">{[loc.address, loc.city].filter(Boolean).join(", ")}</p>}
                        <p className="text-sm text-landing-muted">
                          {[getLocationTypeLabel(loc.type), loc.code, loc.is_default && tx("sede principal", "main site")].filter(Boolean).join(", ")}
                        </p>
                      </div>
                      <div className="flex flex-col gap-3">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[44px] font-semibold leading-none tracking-[-0.05em] tabular-nums">{units}</span>
                          <span className="text-[15px] text-landing-muted">{units === 1 ? tx("unidad", "unit") : tx("unidades", "units")}</span>
                        </div>
                        <Bar value={(units / maxUnits) * 100} className="h-2.5" />
                      </div>
                      <div className="flex items-center gap-1 lg:justify-end">
                        <Button variant="outline" size="sm" onClick={() => navigate(`/inventario?location=${loc.id}`)}>{tx("Ver stock", "View stock")}</Button>
                        {canManageLocations && (
                          <>
                            <IconButton label={tx(`Editar ${loc.name}`, `Edit ${loc.name}`)} icon={Pencil} onClick={() => openEditModal(loc)} />
                            {loc.is_default ? (
                              <span className="hidden w-10 lg:block" />
                            ) : (
                              <IconButton label={tx(`Eliminar ${loc.name}`, `Delete ${loc.name}`)} icon={Trash2} onClick={() => setDeleteConfirmLocation(loc)} />
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Rise>
        )}
      </Page>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-[680px]">
          <DialogHeader>
            <DialogTitle>{editingLocation ? tx(`Editar ${editingLocation.name}`, `Edit ${editingLocation.name}`) : tx("Nueva ubicación", "New location")}</DialogTitle>
            <DialogDescription>{tx("Una planta, obra, depósito o pañol con su propio stock.", "A plant, job site, warehouse or toolroom with its own stock.")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveLocation} className="flex flex-col gap-5">
            <Field label={tx("Nombre", "Name")} htmlFor="loc-name">
              <Input id="loc-name" required placeholder={tx("Ej: Obra Torre Norte", "E.g. North Tower site")} value={formName} onChange={(e) => setFormName(e.target.value)} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={tx("Tipo", "Type")} htmlFor="loc-type">
                <Select value={formType} onValueChange={(value: LocationType) => setFormType(value)}>
                  <SelectTrigger id="loc-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {typeOptions.map((type) => <SelectItem key={type} value={type}>{getLocationTypeLabel(type)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={tx("Código (opcional)", "Code (optional)")} htmlFor="loc-code">
                <Input id="loc-code" placeholder={tx("Ej: OBR-24", "E.g. SITE-24")} value={formCode} onChange={(e) => setFormCode(e.target.value)} />
              </Field>
              <Field label={tx("Dirección (opcional)", "Address (optional)")} htmlFor="loc-address">
                <Input id="loc-address" placeholder={tx("Ej: Av. Industrial 450", "E.g. 450 Industrial Ave")} value={formAddress} onChange={(e) => setFormAddress(e.target.value)} />
              </Field>
              <Field label={tx("Ciudad o zona (opcional)", "City or area (optional)")} htmlFor="loc-city">
                <Input id="loc-city" placeholder={tx("Ej: Salta", "E.g. Salta")} value={formCity} onChange={(e) => setFormCity(e.target.value)} />
              </Field>
            </div>
            <Field label={tx("Indicaciones (opcional)", "Directions (optional)")} htmlFor="loc-notes">
              <Textarea id="loc-notes" rows={3} placeholder={tx("Ej: acceso por portón 2 con remito físico", "E.g. enter through gate 2 with the paper waybill")} value={formNotes} onChange={(e) => setFormNotes(e.target.value)} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? tx("Guardando", "Saving") : editingLocation ? tx("Guardar cambios", "Save changes") : tx("Crear ubicación", "Create location")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteConfirmLocation} onOpenChange={(open) => !open && setDeleteConfirmLocation(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx(`¿Eliminar ${deleteConfirmLocation?.name}?`, `Delete ${deleteConfirmLocation?.name}?`)}</AlertDialogTitle>
            <AlertDialogDescription>
              {tx(
                `También se borra el stock que tiene cargado (${stockCounts[deleteConfirmLocation?.id ?? ""] || 0} unidades). Si ya tuvo envíos, el sistema no permite eliminarla.`,
                `The stock recorded there (${stockCounts[deleteConfirmLocation?.id ?? ""] || 0} units) is deleted too. A site that has had shipments cannot be deleted.`,
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("Cancelar", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLocation} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{tx("Eliminar", "Delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
