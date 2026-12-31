import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, FileSpreadsheet, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import {
  Bar,
  BigNumber,
  DialogSplit,
  EmptyState,
  Field,
  IconButton,
  LoadingRows,
  Page,
  PageHeader,
  Rise,
  RouteLine,
  SearchField,
  Segments,
  splitDialog,
  Status,
  Stepper,
  TwoLines,
  useMovementLabel,
  useShortDate,
  useTx,
} from "@/components/app/kit";
import { ExcelImportModal } from "@/components/ExcelImportModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEPPItems, eppKeys } from "@/hooks/useEPPData";
import {
  useOperationalLocations,
  useOperationalStock,
  useOperationalTransfers,
  useOperationalMovements,
  useInvalidateOperationalData,
} from "@/hooks/useOperationalData";
import { cn } from "@/lib/utils";
import { addEPPItem, updateEPPItem, deleteEPPItem, type EPPItem } from "@/services/eppService";
import { adjustLocationStock } from "@/services/inventoryService";
import { checkRolePermission } from "@/services/permissionService";
import type { LocationStock, MovementLog } from "@/types/inventory";

const LOW_STOCK = 5;

// La importación guarda SI/NO y el formulario Si/No
const normalizeCertified = (value?: string | null) => (/^s[ií]$/i.test(value ?? "") ? "Si" : /^no$/i.test(value ?? "") ? "No" : "");

const CATEGORIES_ES = [
  { value: "cabeza", label: "Cabeza" },
  { value: "manos", label: "Manos" },
  { value: "pies", label: "Pies" },
  { value: "ocular", label: "Ocular" },
  { value: "auditivo", label: "Auditiva" },
  { value: "respiratorio", label: "Respiratoria" },
  { value: "altura", label: "Trabajo en altura" },
  { value: "cuerpo", label: "Ropa de trabajo" },
  { value: "otro", label: "Otros, herramientas e insumos" },
];

const CATEGORIES_EN = [
  { value: "cabeza", label: "Head" },
  { value: "manos", label: "Hands" },
  { value: "pies", label: "Feet" },
  { value: "ocular", label: "Eyes" },
  { value: "auditivo", label: "Hearing" },
  { value: "respiratorio", label: "Respiratory" },
  { value: "altura", label: "Work at height" },
  { value: "cuerpo", label: "Workwear" },
  { value: "otro", label: "Other, tools and supplies" },
];

export default function EPPInventory() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, profile, isAdmin, isLoading: authLoading } = useAuth();
  const { language } = useLanguage();
  const tx = useTx();
  const shortDate = useShortDate();
  const movementLabel = useMovementLabel();
  const hour = (value: string) => new Date(value).toLocaleTimeString(language === "en" ? "en-US" : "es-AR", { hour: "2-digit", minute: "2-digit" });
  const renderPath = (m: MovementLog) => {
    const from = m.from_location_name;
    const to = m.to_location_name || m.employee_name;
    if (from && to && from !== to) {
      return <span className="inline-flex flex-wrap items-center gap-2">{from} <ArrowRight aria-label={tx("a", "to")} className="h-[15px] w-[15px] text-landing-muted" /> {to}</span>;
    }
    return from || to || "-";
  };
  const companyId = profile?.company_id;
  const CATEGORIES = language === "en" ? CATEGORIES_EN : CATEGORIES_ES;

  const [activeTab, setActiveTab] = useState<string>("catalog");

  const [selectedLocationId, setSelectedLocationId] = useState<string>("all");
  const { data: locations = [], isLoading: loadingLocations } = useOperationalLocations(companyId);
  const { data: locationStockData = [], isLoading: loadingStock } = useOperationalStock(companyId);
  const { data: inTransitTransfers = [], isLoading: loadingTransfers } = useOperationalTransfers(companyId, "en_transito");
  const { data: movements = [], isLoading: loadingMovements } = useOperationalMovements(companyId, 50);
  const isLoadingOperational = loadingLocations || loadingStock || loadingTransfers || loadingMovements;
  const refreshOperationalData = useInvalidateOperationalData(companyId);

  // Stock Adjustment Modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [stockToAdjust, setStockToAdjust] = useState<LocationStock | null>(null);
  const [adjustNewQty, setAdjustNewQty] = useState(0);
  const [adjustReason, setAdjustReason] = useState("");
  const [isAdjusting, setIsAdjusting] = useState(false);

  // Catalog State
  const [permissionsVer, setPermissionsVer] = useState(0);

  useEffect(() => {
    const handlePermissionsUpdated = () => {
      setPermissionsVer((v) => v + 1);
    };
    window.addEventListener("permissions-updated", handlePermissionsUpdated);
    return () => {
      window.removeEventListener("permissions-updated", handlePermissionsUpdated);
    };
  }, []);

  const canManageInventario = useMemo(() => {
    return checkRolePermission(
      profile?.role || (isAdmin ? "admin" : "operativo"),
      "manage_inventario",
      profile?.company_id
    );
  }, [profile?.role, isAdmin, profile?.company_id, permissionsVer]);

  const [isOpenExcelModal, setIsOpenExcelModal] = useState(false);
  const { data: items = [], isLoading: loadingItems } = useEPPItems(companyId);
  const loading = authLoading || !companyId || loadingItems;
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Dialog states for EPP Add/Edit
  const [isOpenAdd, setIsOpenAdd] = useState(false);
  const [isOpenEdit, setIsOpenEdit] = useState(false);
  const [activeItem, setActiveItem] = useState<EPPItem | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("cabeza");
  const [stock, setStock] = useState(0);
  const [typeModel, setTypeModel] = useState("");
  const [brand, setBrand] = useState("");
  const [certified, setCertified] = useState("");
  const [certificationBody, setCertificationBody] = useState("");
  const [certificationNumber, setCertificationNumber] = useState("");

  useEffect(() => {
    const queryLoc = searchParams.get("location");
    if (queryLoc) {
      setSelectedLocationId(queryLoc);
      setActiveTab("locations");
    }
    const view = searchParams.get("view");
    if (view === "in_transit" || view === "movements") setActiveTab(view);
  }, [searchParams]);

  const loadItems = async () => {
    await queryClient.invalidateQueries({ queryKey: eppKeys.all });
    await refreshOperationalData();
  };

  const handleOpenAdd = () => {
    if (!canManageInventario) {
      toast.error("No tenés permisos para catalogar ítems");
      return;
    }
    setName("");
    setDescription("");
    setCategory("cabeza");
    setStock(0);
    setTypeModel("");
    setBrand("");
    setCertified("");
    setCertificationBody("");
    setCertificationNumber("");
    setIsOpenAdd(true);
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageInventario) {
      toast.error("No tenés permisos para catalogar ítems");
      return;
    }
    if (!name) {
      toast.warning("El nombre es obligatorio");
      return;
    }
    try {
      await addEPPItem(companyId!, {
        name,
        stock,
        description: description || null,
        category,
        type_model: typeModel || null,
        brand: brand || null,
        certified: certified || null,
        certification_body: (certified === "Si" && certificationBody) || null,
        certification_number: (certified === "Si" && certificationNumber) || null,
      });
      toast.success("Elemento catalogado con éxito");
      setIsOpenAdd(false);
      loadItems();
    } catch (err: any) {
      toast.error("Error al catalogar: " + err.message);
      loadItems();
    }
  };

  const handleOpenEdit = (item: EPPItem) => {
    if (!canManageInventario) {
      toast.error("No tenés permisos para modificar ítems");
      return;
    }
    setActiveItem(item);
    setName(item.name);
    setDescription(item.description || "");
    setCategory(item.category || "cabeza");
    setStock(item.stock);
    setTypeModel(item.type_model || "");
    setBrand(item.brand || "");
    setCertified(normalizeCertified(item.certified));
    setCertificationBody(item.certification_body || "");
    setCertificationNumber(item.certification_number || "");
    setIsOpenEdit(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageInventario) {
      toast.error("No tenés permisos para modificar ítems");
      return;
    }
    if (!activeItem) return;
    if (!name) {
      toast.warning("El nombre es obligatorio");
      return;
    }
    try {
      await updateEPPItem(activeItem.id, {
        name,
        description: description || null,
        category,
        type_model: typeModel || null,
        brand: brand || null,
        certified: certified || null,
        certification_body: (certified === "Si" && certificationBody) || null,
        certification_number: (certified === "Si" && certificationNumber) || null,
      });
      toast.success("Elemento actualizado con éxito");
      setIsOpenEdit(false);
      loadItems();
    } catch (err: any) {
      toast.error("Error al editar: " + err.message);
    }
  };

  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string } | null>(null);

  const handleDelete = (id: string, name: string) => {
    if (!canManageInventario) {
      toast.error("No tenés permisos para eliminar ítems");
      return;
    }
    setItemToDelete({ id, name });
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await deleteEPPItem(itemToDelete.id);
      toast.success("Elemento eliminado con éxito");
      loadItems();
    } catch (err: any) {
      toast.error("Error al eliminar: " + err.message);
    } finally {
      setItemToDelete(null);
    }
  };

  // Open Adjustment Modal
  const openAdjustModal = (stockRow: LocationStock) => {
    setStockToAdjust(stockRow);
    setAdjustNewQty(stockRow.quantity);
    setAdjustReason(tx("Recuento físico", "Physical count"));
    setAdjustModalOpen(true);
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !stockToAdjust) return;

    setIsAdjusting(true);
    try {
      await adjustLocationStock({
        companyId,
        locationId: stockToAdjust.location_id,
        itemId: stockToAdjust.item_id,
        newQuantity: adjustNewQty,
        reason: adjustReason.trim() || "Ajuste manual",
        userId: user?.id,
      });
      toast.success("Stock ajustado y registrado en la cadena de auditoría.");
      setAdjustModalOpen(false);
      refreshOperationalData();
    } catch (err: any) {
      console.error("Error al ajustar stock:", err);
      toast.error(err.message || "Error al ajustar inventario.");
    } finally {
      setIsAdjusting(false);
    }
  };

  // Filters
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.brand && item.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.type_model && item.type_model.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [items, searchQuery, categoryFilter]);

  const filteredLocationStock = useMemo(() => {
    return locationStockData.filter((row) => {
      const matchesLoc = selectedLocationId === "all" || row.location_id === selectedLocationId;
      const matchesSearch =
        !searchQuery ||
        row.item_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.location_name?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesLoc && matchesSearch;
    });
  }, [locationStockData, selectedLocationId, searchQuery]);

  const inTransitCount = useMemo(() => {
    return inTransitTransfers.reduce((acc, t) => acc + (t.total_units_dispatched || 0), 0);
  }, [inTransitTransfers]);

  const categoryLabel = (value?: string | null) => CATEGORIES.find((cat) => cat.value === value)?.label || tx("Otros", "Other");
  const maxStock = Math.max(1, ...items.map((item) => item.stock));
  const maxLocationStock = Math.max(1, ...filteredLocationStock.map((row) => row.quantity));

  // Con todas las sedes a la vista, una fila por ítem y una columna por sede.
  const matrix = useMemo(() => {
    const byItem = new Map<string, { id: string; name: string; type?: string; total: number; cells: Record<string, LocationStock> }>();
    filteredLocationStock.forEach((row) => {
      const entry = byItem.get(row.item_id) ?? { id: row.item_id, name: row.item_name || "-", type: row.item_type, total: 0, cells: {} };
      entry.total += row.quantity || 0;
      entry.cells[row.location_id] = row;
      byItem.set(row.item_id, entry);
    });
    return [...byItem.values()];
  }, [filteredLocationStock]);

  const difference = stockToAdjust ? adjustNewQty - stockToAdjust.quantity : 0;

  const renderItemForm = (mode: "add" | "edit") => {
    const close = () => (mode === "add" ? setIsOpenAdd(false) : setIsOpenEdit(false));
    return (
      <form onSubmit={mode === "add" ? handleSaveAdd : handleSaveEdit} className="flex flex-col gap-5">
        <Field label={tx("Nombre", "Name")} htmlFor="item-name">
          <Input id="item-name" required placeholder={tx("Ej: Casco de seguridad", "E.g. Hard hat")} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={tx("Categoría", "Category")} htmlFor="item-category">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger id="item-category"><SelectValue /></SelectTrigger>
            <SelectContent>{CATEGORIES.map((cat) => <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tx("Marca", "Brand")} htmlFor="item-brand">
            <Input id="item-brand" placeholder={tx("Ej: 3M, Libus", "E.g. 3M, Libus")} value={brand} onChange={(e) => setBrand(e.target.value)} />
          </Field>
          <Field label={tx("Tipo o modelo", "Type or model")} htmlFor="item-model">
            <Input id="item-model" placeholder={tx("Ej: H-700", "E.g. H-700")} value={typeModel} onChange={(e) => setTypeModel(e.target.value)} />
          </Field>
          {mode === "add" && (
            <Field label={tx("Stock inicial", "Opening stock")} htmlFor="item-stock">
              <Input id="item-stock" type="number" min="0" value={stock} onChange={(e) => setStock(parseInt(e.target.value) || 0)} />
            </Field>
          )}
          <Field label={tx("Homologado", "Certified")} htmlFor="item-certified">
            <Select value={certified} onValueChange={setCertified}>
              <SelectTrigger id="item-certified"><SelectValue placeholder={tx("Sin especificar", "Not specified")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Si">{tx("Sí", "Yes")}</SelectItem>
                <SelectItem value="No">No</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {certified === "Si" && (
            <>
              <Field label={tx("Norma u organismo", "Standard or body")} htmlFor="item-cert-body">
                <Input id="item-cert-body" placeholder={tx("Ej: IRAM 3620", "E.g. IRAM 3620")} value={certificationBody} onChange={(e) => setCertificationBody(e.target.value)} />
              </Field>
              <Field label={tx("Número de certificado", "Certificate number")} htmlFor="item-cert-number">
                <Input id="item-cert-number" value={certificationNumber} onChange={(e) => setCertificationNumber(e.target.value)} />
              </Field>
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>{tx("Cancelar", "Cancel")}</Button>
          <Button type="submit">{mode === "add" ? tx("Agregar al catálogo", "Add to catalog") : tx("Guardar cambios", "Save changes")}</Button>
        </DialogFooter>
      </form>
    );
  };

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={tx("Inventario", "Inventory")}
          description={tx("Qué hay, dónde está y cómo llegó hasta ahí.", "What you have, where it is and how it got there.")}
          actions={
            canManageInventario && (
              <>
                <Button variant="outline" onClick={() => setIsOpenExcelModal(true)}><FileSpreadsheet aria-hidden="true" /> {tx("Importar Excel", "Import Excel")}</Button>
                <Button onClick={handleOpenAdd}><Plus aria-hidden="true" /> {tx("Agregar ítem", "Add item")}</Button>
              </>
            )
          }
        />

        <Rise delay={0.08} className="flex flex-col gap-7">
          <Segments
            label={tx("Vistas de inventario", "Inventory views")}
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: "catalog", label: tx("Catálogo", "Catalog"), count: loading ? undefined : items.length },
              { value: "locations", label: tx("Stock por sede", "Stock by site"), count: isLoadingOperational ? undefined : locations.length },
              { value: "in_transit", label: tx("En tránsito", "In transit"), count: isLoadingOperational ? undefined : inTransitTransfers.length },
              { value: "movements", label: tx("Trazabilidad", "Traceability") },
            ]}
          />

          {activeTab === "catalog" && (
            <>
              {(items.length > 0 || loading) && (
                <div className="flex flex-wrap gap-3">
                  <SearchField value={searchQuery} onChange={setSearchQuery} placeholder={tx("Buscar por nombre, modelo o marca", "Search by name, model or brand")} />
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger aria-label={tx("Filtrar por categoría", "Filter by category")} className="w-full sm:w-[240px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{tx("Todas las categorías", "All categories")}</SelectItem>
                      {CATEGORIES.map((cat) => <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {loading ? (
                <LoadingRows rows={5} />
              ) : items.length === 0 ? (
                <EmptyState
                  title={tx("Cargá tu primer ítem", "Add your first item")}
                  description={tx("Podés sumarlos de a uno o traer toda la lista desde un Excel.", "Add them one by one or bring the whole list from Excel.")}
                  action={
                    canManageInventario && (
                      <>
                        <Button onClick={handleOpenAdd}><Plus aria-hidden="true" /> {tx("Agregar ítem", "Add item")}</Button>
                        <Button variant="outline" onClick={() => setIsOpenExcelModal(true)}><FileSpreadsheet aria-hidden="true" /> {tx("Importar Excel", "Import Excel")}</Button>
                      </>
                    )
                  }
                />
              ) : filteredItems.length === 0 ? (
                <EmptyState
                  title={tx("Ningún ítem coincide", "No item matches")}
                  description={tx("Probá con otro nombre o cambiá la categoría.", "Try another name or change the category.")}
                  action={<Button variant="outline" onClick={() => { setSearchQuery(""); setCategoryFilter("all"); }}>{tx("Ver todos", "Show all")}</Button>}
                />
              ) : (
                <>
                  <Table className="hidden md:table">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[27%]">{tx("Ítem", "Item")}</TableHead>
                        <TableHead className="w-[19%]">{tx("Marca y modelo", "Brand and model")}</TableHead>
                        <TableHead className="w-[14%]">{tx("Homologación", "Certification")}</TableHead>
                        <TableHead><span className="sr-only">{tx("Nivel de stock", "Stock level")}</span></TableHead>
                        <TableHead className="w-[10%] text-right">{tx("Unidades", "Units")}</TableHead>
                        <TableHead className="w-[100px]"><span className="sr-only">{tx("Acciones", "Actions")}</span></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredItems.map((item) => {
                        const low = item.stock <= LOW_STOCK;
                        return (
                          <TableRow key={item.id}>
                            <TableCell><TwoLines title={item.name} sub={categoryLabel(item.category)} /></TableCell>
                            <TableCell>{[item.brand, item.type_model].filter(Boolean).join(" ") || "-"}</TableCell>
                            <TableCell className={item.certified === "Si" ? undefined : "text-landing-muted"}>{item.certified === "Si" ? tx("Homologado", "Certified") : tx("Sin homologar", "Not certified")}</TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-2">
                                <Bar value={(item.stock / maxStock) * 100} tone={low ? "warn" : "ink"} />
                                {low && <Status kind="warn" className="text-[13px]">{tx("Stock crítico", "Critical stock")}</Status>}
                              </div>
                            </TableCell>
                            <TableCell className={cn("text-right text-2xl font-semibold tracking-[-0.04em]", low && "text-landing-warn")}>{item.stock}</TableCell>
                            <TableCell className="text-right">
                              {canManageInventario && (
                                <div className="flex justify-end">
                                  <IconButton label={tx(`Editar ${item.name}`, `Edit ${item.name}`)} icon={Pencil} onClick={() => handleOpenEdit(item)} />
                                  <IconButton label={tx(`Eliminar ${item.name}`, `Delete ${item.name}`)} icon={Trash2} onClick={() => handleDelete(item.id, item.name)} />
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>

                  <ul className="border-t border-landing-line md:hidden">
                    {filteredItems.map((item) => {
                      const low = item.stock <= LOW_STOCK;
                      return (
                        <li key={item.id} className="flex flex-col gap-3 border-b border-landing-line py-4 last:border-b-0">
                          <div className="flex items-start justify-between gap-4">
                            <TwoLines className="text-[17px]" title={item.name} sub={[categoryLabel(item.category), [item.brand, item.type_model].filter(Boolean).join(" ")].filter(Boolean).join(", ")} />
                            <span className={cn("text-[28px] font-semibold leading-none tracking-[-0.04em] tabular-nums", low && "text-landing-warn")}>{item.stock}</span>
                          </div>
                          <Bar value={(item.stock / maxStock) * 100} tone={low ? "warn" : "ink"} className="h-1.5" />
                          <div className="flex min-h-10 items-center justify-between">
                            {low ? <Status kind="warn">{tx("Stock crítico", "Critical stock")}</Status> : <span className="text-sm text-landing-muted">{item.certified === "Si" ? tx("Homologado", "Certified") : tx("Sin homologar", "Not certified")}</span>}
                            {canManageInventario && (
                              <div className="flex">
                                <IconButton label={tx(`Editar ${item.name}`, `Edit ${item.name}`)} icon={Pencil} onClick={() => handleOpenEdit(item)} />
                                <IconButton label={tx(`Eliminar ${item.name}`, `Delete ${item.name}`)} icon={Trash2} onClick={() => handleDelete(item.id, item.name)} />
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}

          {activeTab === "locations" && (
            <>
              <div className="flex flex-wrap gap-3">
                <SearchField value={searchQuery} onChange={setSearchQuery} placeholder={tx("Buscar ítem o sede", "Search item or site")} />
                <Select value={selectedLocationId} onValueChange={setSelectedLocationId}>
                  <SelectTrigger aria-label={tx("Elegir sede", "Choose site")} className="w-full sm:w-[260px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{tx("Todas las sedes", "All sites")}</SelectItem>
                    {locations.map((loc) => <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {isLoadingOperational ? (
                <LoadingRows rows={5} />
              ) : filteredLocationStock.length === 0 ? (
                <EmptyState
                  title={tx("Todavía no hay stock acá", "No stock here yet")}
                  description={tx("Mandá un despacho a esta sede o agregá ítems con stock inicial.", "Send a dispatch to this site or add items with opening stock.")}
                  action={<Button variant="outline" onClick={() => navigate("/transferencias")}>{tx("Ir a transferencias", "Go to transfers")}</Button>}
                />
              ) : selectedLocationId === "all" ? (
                <Table style={{ minWidth: 260 + locations.length * 130 }}>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[24%]">{tx("Ítem", "Item")}</TableHead>
                      {locations.map((loc) => <TableHead key={loc.id}>{loc.name}</TableHead>)}
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {matrix.map((row) => {
                      const low = row.total <= LOW_STOCK;
                      return (
                        <TableRow key={row.id}>
                          <TableCell className="font-medium">{row.name}</TableCell>
                          {locations.map((loc) => {
                            const cell = row.cells[loc.id];
                            const units = cell?.quantity ?? 0;
                            const content = (
                              <>
                                <span className={cn("text-xl font-medium tracking-[-0.03em]", low ? "text-landing-warn" : !units && "text-landing-muted")}>{units}</span>
                                <Bar value={(units / maxLocationStock) * 100} tone={low ? "warn" : "ink"} className="h-[5px]" />
                              </>
                            );
                            return (
                              <TableCell key={loc.id}>
                                {cell && canManageInventario ? (
                                  <button
                                    type="button"
                                    title={tx("Ajustar conteo", "Adjust count")}
                                    aria-label={tx(`Ajustar ${row.name} en ${loc.name}, ${units} unidades`, `Adjust ${row.name} at ${loc.name}, ${units} units`)}
                                    onClick={() => openAdjustModal(cell)}
                                    className="-m-2 flex w-[calc(100%+16px)] flex-col gap-2 rounded-xl p-2 text-left transition-colors hover:bg-landing-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-landing-ink"
                                  >
                                    {content}
                                  </button>
                                ) : (
                                  <div className="flex flex-col gap-2">{content}</div>
                                )}
                              </TableCell>
                            );
                          })}
                          <TableCell className={cn("text-right text-xl font-semibold", low && "text-landing-warn")}>{row.total}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <ul className="border-t border-landing-line">
                  {filteredLocationStock.map((row) => (
                    <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-3 border-b border-landing-line py-5 last:border-b-0 md:grid-cols-[minmax(0,3fr)_minmax(0,5fr)_auto]">
                      <TwoLines className="text-[17px]" title={row.item_name} sub={row.location_name} />
                      <div className="order-last col-span-2 flex items-center gap-4 md:order-none md:col-span-1">
                        <Bar value={(row.quantity / maxLocationStock) * 100} className="h-2 flex-1" />
                        <span className="min-w-14 text-right text-2xl font-semibold tracking-[-0.04em] tabular-nums">{row.quantity}</span>
                      </div>
                      {canManageInventario && <Button size="sm" variant="outline" onClick={() => openAdjustModal(row)}><SlidersHorizontal aria-hidden="true" /> {tx("Ajustar", "Adjust")}</Button>}
                    </li>
                  ))}
                </ul>
              )}
              {selectedLocationId === "all" && canManageInventario && matrix.length > 0 && !isLoadingOperational && (
                <p className="text-sm text-landing-muted">{tx("Tocá un número para corregir el conteo de esa sede.", "Select a number to correct the count at that site.")}</p>
              )}
            </>
          )}

          {activeTab === "in_transit" &&
            (isLoadingOperational ? (
              <LoadingRows rows={3} />
            ) : inTransitTransfers.length === 0 ? (
              <EmptyState
                title={tx("No hay nada en camino", "Nothing on the way")}
                description={tx("Todo lo que se despachó ya se recibió en destino.", "Everything dispatched has been received.")}
                action={<Button variant="outline" onClick={() => navigate("/transferencias")}>{tx("Ver transferencias", "View transfers")}</Button>}
              />
            ) : (
              <>
                <BigNumber value={inTransitCount} unit={tx(`${inTransitCount === 1 ? "unidad" : "unidades"} en camino`, `${inTransitCount === 1 ? "unit" : "units"} on the way`)} />
                <ul className="border-t border-landing-line">
                  {inTransitTransfers.map((trf) => (
                    <li key={trf.id} className="grid items-center gap-x-12 gap-y-5 border-b border-landing-line py-7 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="flex min-w-0 flex-col gap-5">
                        <span className="text-[15px] text-landing-muted">
                          {tx(`${trf.tracking_code}, salió el ${shortDate(trf.dispatched_at || trf.created_at)} con ${trf.total_units_dispatched || 0} unidades`, `${trf.tracking_code}, left ${shortDate(trf.dispatched_at || trf.created_at)} with ${trf.total_units_dispatched || 0} units`)}
                        </span>
                        <RouteLine from={trf.origin_location_name || "-"} to={trf.destination_location_name || "-"} state="moving" />
                      </div>
                      <Button size="sm" className="justify-self-start" onClick={() => navigate(`/recepcion/${trf.tracking_code}`)}>{tx("Recibir", "Receive")}</Button>
                    </li>
                  ))}
                </ul>
              </>
            ))}

          {activeTab === "movements" &&
            (isLoadingOperational ? (
              <LoadingRows rows={6} />
            ) : movements.length === 0 ? (
              <EmptyState
                title={tx("Todavía no hay movimientos", "No movements yet")}
                description={tx("Cada despacho, recepción, entrega y ajuste va a quedar anotado acá.", "Every dispatch, reception, delivery and adjustment will be logged here.")}
              />
            ) : (
              <>
                <Table className="hidden md:table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{tx("Fecha", "Date")}</TableHead>
                      <TableHead>{tx("Movimiento", "Movement")}</TableHead>
                      <TableHead>{tx("Ítem", "Item")}</TableHead>
                      <TableHead>{tx("Cantidad", "Quantity")}</TableHead>
                      <TableHead>{tx("Recorrido", "Route")}</TableHead>
                      <TableHead>{tx("Responsable", "By")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="whitespace-nowrap">{shortDate(m.created_at)}, {hour(m.created_at)}</TableCell>
                        <TableCell className="font-medium">{movementLabel(m.movement_type)}</TableCell>
                        <TableCell>{m.item_name}</TableCell>
                        <TableCell>{m.quantity}</TableCell>
                        <TableCell>{renderPath(m)}</TableCell>
                        <TableCell>{m.responsible_name || tx("Sistema", "System")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <ul className="border-t border-landing-line md:hidden">
                  {movements.map((m) => (
                    <li key={m.id} className="flex flex-col gap-1.5 border-b border-landing-line py-4 last:border-b-0">
                      <div className="flex justify-between gap-4">
                        <span className="text-[17px] font-medium">{movementLabel(m.movement_type)}</span>
                        <span className="whitespace-nowrap text-sm text-landing-muted">{shortDate(m.created_at)}, {hour(m.created_at)}</span>
                      </div>
                      <span className="text-[15px]">{m.quantity} {m.item_name}</span>
                      <span className="text-[15px] text-landing-soft">{renderPath(m)}</span>
                      <span className="text-sm text-landing-muted">{m.responsible_name || tx("Sistema", "System")}</span>
                    </li>
                  ))}
                </ul>
              </>
            ))}
        </Rise>
      </Page>

      <Dialog open={adjustModalOpen} onOpenChange={setAdjustModalOpen}>
        <DialogContent className={cn(splitDialog, "max-w-[800px]")}>
          {stockToAdjust && (
            <DialogSplit
              aside={
                <div aria-live="polite" className={cn("flex flex-col gap-4", difference ? "text-landing-warn" : "text-landing-green")}>
                  <span className="text-[15px] text-landing-soft">{tx("Diferencia con el sistema", "Difference with the system")}</span>
                  <span className="text-[96px] font-semibold leading-[.9] tracking-[-0.06em] tabular-nums">{difference > 0 ? `+${difference}` : difference < 0 ? `−${-difference}` : 0}</span>
                  <span className="font-medium">
                    {difference < 0 ? tx("Hay menos de lo registrado", "Less than recorded") : difference > 0 ? tx("Hay más de lo registrado", "More than recorded") : tx("Coincide", "Matches")}
                  </span>
                </div>
              }
            >
              <DialogHeader>
                <DialogTitle>{tx("Ajustar stock", "Adjust stock")}</DialogTitle>
                <DialogDescription>{stockToAdjust.item_name}, {stockToAdjust.location_name}.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveAdjustment} className="flex flex-col gap-5">
                <div className="flex justify-between border-b border-landing-line pb-[18px]">
                  <span>{tx("En el sistema", "In the system")}</span>
                  <span className="font-semibold">{stockToAdjust.quantity}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>{tx("Contado a mano", "Counted by hand")}</span>
                  <Stepper label={tx("Contado a mano", "Counted by hand")} value={adjustNewQty} onChange={setAdjustNewQty} />
                </div>
                <Field label={tx("Motivo", "Reason")} htmlFor="adj-reason" hint={tx("Queda en la trazabilidad con tu nombre y la fecha.", "It stays in the log with your name and the date.")}>
                  <Input id="adj-reason" required placeholder={tx("Ej: recuento físico, rotura", "E.g. physical count, breakage")} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} />
                </Field>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setAdjustModalOpen(false)}>{tx("Cancelar", "Cancel")}</Button>
                  <Button type="submit" disabled={isAdjusting}>{isAdjusting ? tx("Guardando", "Saving") : tx("Guardar ajuste", "Save adjustment")}</Button>
                </DialogFooter>
              </form>
            </DialogSplit>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isOpenAdd} onOpenChange={setIsOpenAdd}>
        <DialogContent className="max-w-[640px]">
          <DialogHeader>
            <DialogTitle>{tx("Agregar un ítem", "Add an item")}</DialogTitle>
            <DialogDescription>{tx("Lo que cargues acá aparece en las entregas y en la planilla 299.", "What you add here shows up in deliveries and in form 299.")}</DialogDescription>
          </DialogHeader>
          {renderItemForm("add")}
        </DialogContent>
      </Dialog>

      <Dialog open={isOpenEdit} onOpenChange={setIsOpenEdit}>
        <DialogContent className="max-w-[640px]">
          <DialogHeader>
            <DialogTitle>{tx(`Editar ${activeItem?.name ?? ""}`, `Edit ${activeItem?.name ?? ""}`)}</DialogTitle>
            <DialogDescription>{tx("El stock se corrige desde Stock por sede.", "Correct the stock from Stock by site.")}</DialogDescription>
          </DialogHeader>
          {renderItemForm("edit")}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(itemToDelete)} onOpenChange={(open) => !open && setItemToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx(`¿Eliminar ${itemToDelete?.name}?`, `Delete ${itemToDelete?.name}?`)}</AlertDialogTitle>
            <AlertDialogDescription>{tx("Deja de aparecer en el catálogo y en las entregas nuevas.", "It will no longer show in the catalog or in new deliveries.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("Cancelar", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{tx("Eliminar", "Delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ExcelImportModal open={isOpenExcelModal} onOpenChange={setIsOpenExcelModal} type="epp" companyId={companyId || ""} onSuccess={loadItems} />
    </AppLayout>
  );
}
