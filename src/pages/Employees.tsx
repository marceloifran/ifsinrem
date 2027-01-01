import { useState, useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, EyeOff, FileDown, FileSpreadsheet, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Loading, preloadImage } from "@/components/app/Loading";
import { AffidavitModal } from "@/components/AffidavitModal";
import {
  Blocks,
  EmptyState,
  Field,
  IconButton,
  InkCard,
  Page,
  PageHeader,
  Rise,
  SearchField,
  Status,
  Stepper,
  TwoLines,
  useShortDate,
  useTx,
} from "@/components/app/kit";
import AppLayout from "@/components/AppLayout";
import { ExcelImportModal } from "@/components/ExcelImportModal";
import { useMediaQuery } from "@/components/landing/shared";
import { SignaturePad } from "@/components/SignaturePad";
import { SignedReceipt, type SignedDelivery } from "@/components/SignedReceipt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  eppKeys,
  getCachedSignatureUrl,
  hasWorkerSignedBefore,
  syncDelivery,
  useEmployees,
  useEPPDeliveries,
  useEPPItems,
  useSignatureAudit,
} from "@/hooks/useEPPData";
import { supabase } from "@/integrations/supabase/client";
import { localDate } from "@/lib/localDate";
import { useInvalidateOperationalData } from "@/hooks/useOperationalData";
import { cn } from "@/lib/utils";
import {
  addEmployee,
  updateEmployee,
  addEPPDelivery,
  signEPPDelivery,
  deletePendingDelivery,
  getEmployeeEPPDeliveries,
  getAllEmployeeEPPDeliveries,
  generateForm299PDF,
  type Employee,
  type EPPDelivery,
  type SignatureDetails,
} from "@/services/eppService";
import { checkRolePermission } from "@/services/permissionService";

export default function Employees() {
  const tx = useTx();
  const shortDate = useShortDate();
  const isWide = useMediaQuery("(min-width: 1024px)");
  const { user, profile, isAdmin, isLoading: authLoading } = useAuth();
  const companyId = profile?.company_id;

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

  const canManageOperarios = useMemo(() => {
    return checkRolePermission(
      profile?.role || (isAdmin ? "admin" : "operativo"),
      "manage_operarios",
      profile?.company_id
    );
  }, [profile?.role, isAdmin, profile?.company_id, permissionsVer]);

  const [isOpenExcelModal, setIsOpenExcelModal] = useState(false);

  // React Query queries
  const { data: employees = [], isLoading: loadingEmployees } = useEmployees(companyId);
  const { data: eppItems = [], isLoading: loadingItems } = useEPPItems(companyId);
  const { data: deliveries = [], isLoading: loadingDeliveries } = useEPPDeliveries(companyId);
  const queryClient = useQueryClient();

  const loading = authLoading || loadingEmployees || loadingItems || loadingDeliveries;
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog states
  const [isOpenAdd, setIsOpenAdd] = useState(false);
  const [isOpenEdit, setIsOpenEdit] = useState(false);
  const [activeEmployee, setActiveEmployee] = useState<Employee | null>(null);

  // Detail Modal states
  const [selectedEmployeeForDetail, setSelectedEmployeeForDetail] = useState<Employee | null>(null);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [sigUrls, setSigUrls] = useState<Record<string, string>>({});
  const [visibleSignatureIds, setVisibleSignatureIds] = useState<Record<string, boolean>>({});
  const [loadingSignatureIds, setLoadingSignatureIds] = useState<Record<string, boolean>>({});

  // EPP Planilla 299 Preview Modal states
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [previewEmployee, setPreviewEmployee] = useState<Employee | null>(null);
  const [previewDeliveries, setPreviewDeliveries] = useState<EPPDelivery[]>([]);
  const [previewCompany, setPreviewCompany] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Quick delivery state inside details
  const [quickEppId, setQuickEppId] = useState("");
  const [quickQty, setQuickQty] = useState(1);
  const [quickNotes, setQuickNotes] = useState("");
  const [savingQuickDelivery, setSavingQuickDelivery] = useState(false);

  // In-situ signature inside details
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const signatureAudit = useSignatureAudit(showSignatureDialog);
  const [deliveryToSign, setDeliveryToSign] = useState<EPPDelivery | null>(null);
  const [signedDelivery, setSignedDelivery] = useState<SignedDelivery | null>(null);
  const itemOf = (delivery: EPPDelivery | null) =>
    delivery?.epp_item?.name || eppItems.find((item) => item.id === delivery?.epp_item_id)?.name;

  // Affidavit modal states for first-time signers
  const [showAffidavitDialog, setShowAffidavitDialog] = useState(false);
  const [pendingDeliveryToSign, setPendingDeliveryToSign] = useState<EPPDelivery | null>(null);
  const [acceptedStatement, setAcceptedStatement] = useState("");
  const [deliveryToVoid, setDeliveryToVoid] = useState<EPPDelivery | null>(null);
  const refreshOperationalData = useInvalidateOperationalData(companyId);

  // General Form states
  const [name, setName] = useState("");
  const [dniCuil, setDniCuil] = useState("");
  const [fileNumber, setFileNumber] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState("activo");
  const [jobDescription, setJobDescription] = useState("");
  const [requiredEpps, setRequiredEpps] = useState("");

  useEffect(() => {
    if (!companyId) return;

    // Auto-reload data on voice change event
    const handleDataChange = () => {
      queryClient.invalidateQueries({ queryKey: eppKeys.all });
    };

    window.addEventListener("epp-data-changed", handleDataChange);
    return () => {
      window.removeEventListener("epp-data-changed", handleDataChange);
    };
  }, [companyId, queryClient]);

  const loadData = async () => {
    if (!companyId) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: eppKeys.employees(companyId) }),
      queryClient.invalidateQueries({ queryKey: eppKeys.items(companyId) }),
      queryClient.invalidateQueries({ queryKey: eppKeys.deliveries(companyId) }),
    ]);
  };

  const handleOpenAdd = () => {
    if (!canManageOperarios) {
      toast.error("No tenés permisos para registrar trabajadores");
      return;
    }
    setName("");
    setDniCuil("");
    setFileNumber("");
    setJobTitle("");
    setPhone("");
    setStatus("activo");
    setJobDescription("");
    setRequiredEpps("");
    setIsOpenAdd(true);
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageOperarios) {
      toast.error("No tenés permisos para registrar trabajadores");
      return;
    }
    if (!name || !dniCuil) {
      toast.warning("Nombre y DNI/CUIL son obligatorios");
      return;
    }
    try {
      await addEmployee(companyId!, {
        name,
        dni_cuil: dniCuil,
        file_number: fileNumber || null,
        job_title: jobTitle || null,
        phone: phone || null,
        status,
        job_description: jobDescription || null,
        required_epps: requiredEpps || null,
      });
      toast.success("Trabajador registrado con éxito");
      setIsOpenAdd(false);
      loadData();
    } catch (err: any) {
      toast.error("Error al agregar operario: " + err.message);
    }
  };

  const handleOpenEdit = (emp: Employee) => {
    if (!canManageOperarios) {
      toast.error("No tenés permisos para modificar trabajadores");
      return;
    }
    setActiveEmployee(emp);
    setName(emp.name);
    setDniCuil(emp.dni_cuil);
    setFileNumber(emp.file_number || "");
    setJobTitle(emp.job_title || "");
    setPhone(emp.phone || "");
    setStatus(emp.status);
    setJobDescription(emp.job_description || "");
    setRequiredEpps(emp.required_epps || "");
    setIsOpenEdit(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageOperarios) {
      toast.error("No tenés permisos para modificar trabajadores");
      return;
    }
    if (!activeEmployee) return;
    if (!name || !dniCuil) {
      toast.warning("Nombre y DNI/CUIL son obligatorios");
      return;
    }
    try {
      await updateEmployee(activeEmployee.id, {
        name,
        dni_cuil: dniCuil,
        file_number: fileNumber || null,
        job_title: jobTitle || null,
        phone: phone || null,
        status,
        job_description: jobDescription || null,
        required_epps: requiredEpps || null,
      });
      toast.success("Trabajador actualizado");
      setIsOpenEdit(false);
      loadData();
    } catch (err: any) {
      toast.error("Error al actualizar operario: " + err.message);
    }
  };

  const [empToDelete, setEmpToDelete] = useState<{ id: string; name: string } | null>(null);

  const handleDelete = (id: string, name: string) => {
    if (!canManageOperarios) {
      toast.error("No tenés permisos para dar de baja trabajadores");
      return;
    }
    setEmpToDelete({ id, name });
  };

  const confirmDeleteEmp = async () => {
    if (!empToDelete) return;
    try {
      // Se marca inactivo: borrar la fila también borraría sus entregas firmadas.
      await updateEmployee(empToDelete.id, { status: "inactivo" });
      toast.success("Operario dado de baja correctamente");
      loadData();
    } catch (err: any) {
      toast.error("Error al dar de baja: " + err.message);
    } finally {
      setEmpToDelete(null);
    }
  };

  // Open worker details delivery log
  const handleOpenDetails = (emp: Employee) => {
    setSelectedEmployeeForDetail(emp);
    setSigUrls({});
    setVisibleSignatureIds({});
    setQuickEppId(eppItems[0]?.id || "");
    setQuickQty(1);
    setQuickNotes("");
    setShowDetailDialog(true);
  };

  const handleDetailDialogChange = (open: boolean) => {
    setShowDetailDialog(open);
    if (!open) {
      setSigUrls({});
      setVisibleSignatureIds({});
    }
  };

  const handlePreviewDialogChange = (open: boolean) => {
    setShowPreviewDialog(open);
    if (!open) {
      setSigUrls({});
      setVisibleSignatureIds({});
    }
  };

  const handleAddQuickDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeForDetail || !quickEppId) {
      toast.warning("Seleccione un EPP");
      return;
    }

    try {
      setSavingQuickDelivery(true);
      const signedBefore = hasWorkerSignedBefore(companyId!, selectedEmployeeForDetail.id);
      const newDel = await addEPPDelivery(companyId!, {
        employee_id: selectedEmployeeForDetail.id,
        epp_item_id: quickEppId,
        quantity: quickQty,
        delivery_date: localDate(),
        supervisor_id: user!.id,
        status: "pendiente",
        notes: quickNotes || "Entrega directa desde ficha de operario",
      });

      toast.success("Entrega registrada. Lista para firmar.");
      setQuickQty(1);
      setQuickNotes("");

      void syncDelivery(newDel);
      openSignature(newDel, await signedBefore);
    } catch (err: any) {
      toast.error("Error al registrar entrega: " + err.message);
    } finally {
      setSavingQuickDelivery(false);
    }
  };

  const openSignature = (del: EPPDelivery, hasSignedBefore: boolean) => {
    setAcceptedStatement("");
    if (!hasSignedBefore) {
      setPendingDeliveryToSign(del);
      setShowAffidavitDialog(true);
    } else {
      setDeliveryToSign(del);
      setShowSignatureDialog(true);
    }
  };

  const handleOpenSignature = async (del: EPPDelivery) => openSignature(del, await hasWorkerSignedBefore(del.company_id, del.employee_id));

  const handleAcceptAffidavit = (statement: string) => {
    setAcceptedStatement(statement);
    if (pendingDeliveryToSign) {
      setDeliveryToSign(pendingDeliveryToSign);
      setPendingDeliveryToSign(null);
    }
    setShowAffidavitDialog(false);
    setShowSignatureDialog(true);
  };

  const handleSaveSignature = async (sigBase64: string, details: SignatureDetails) => {
    if (!deliveryToSign) return;
    try {
      const signed = await signEPPDelivery(deliveryToSign.id, sigBase64, signatureAudit.current, { ...details, statement: [acceptedStatement, details.statement].filter(Boolean).join(" ") });
      setShowSignatureDialog(false);
      setSignedDelivery({
        id: deliveryToSign.id,
        employeeName: deliveryToSign.employee?.name || selectedEmployeeForDetail?.name || "",
        detail: `${itemOf(deliveryToSign) || "EPP"}, ${deliveryToSign.quantity}`,
      });
      setDeliveryToSign(null);
      void syncDelivery(signed);
      void refreshOperationalData();
    } catch (err: any) {
      toast.error("No se guardó la firma. Probá de nuevo. " + err.message);
    }
  };

  const handleVoidDelivery = async () => {
    if (!deliveryToVoid) return;
    try {
      await deletePendingDelivery(deliveryToVoid.id);
      toast.success(tx("Entrega anulada.", "Delivery voided."));
      await queryClient.invalidateQueries({ queryKey: eppKeys.all });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDeliveryToVoid(null);
    }
  };

  const handleOpenPreview = async (emp: Employee) => {
    try {
      setPreviewLoading(true);
      setPreviewEmployee(emp);
      setPreviewDeliveries([]);
      setShowPreviewDialog(true);

      const employeeDeliveries = await getAllEmployeeEPPDeliveries(emp.company_id, emp.id);
      setPreviewDeliveries(employeeDeliveries.filter((delivery) => delivery.status === "firmado"));

      const { data: companyData } = await supabase
        .from('companies' as any)
        .select('*')
        .eq('id', emp.company_id)
        .single();

      await preloadImage((companyData as { logo_url?: string } | null)?.logo_url);
      setPreviewCompany(companyData || {
        name: profile?.company_name || "",
        cuit: profile?.company_cuit || null,
      });
    } catch (err: any) {
      toast.error("Error al cargar la vista previa: " + err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadFromPreview = async () => {
    if (!previewEmployee) return;
    try {
      toast.loading(`Generando Planilla 299 para ${previewEmployee.name}...`);
      if (previewDeliveries.length === 0) {
        toast.dismiss();
        toast.warning(`No hay entregas firmadas para ${previewEmployee.name}. Por favor, firme las entregas pendientes primero.`);
        return;
      }

      const companyInfo = {
        name: previewCompany?.name || profile?.company_name || "",
        cuit: previewCompany?.cuit || profile?.company_cuit || null,
      };
      await generateForm299PDF(companyInfo, previewEmployee, previewDeliveries);
      toast.dismiss();
      toast.success("Planilla 299 descargada");
    } catch (err: any) {
      toast.dismiss();
      toast.error("Error al generar PDF: " + err.message);
    }
  };

  const filteredEmployees = useMemo(() => {
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.dni_cuil.includes(searchQuery) ||
        (e.job_title && e.job_title.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [employees, searchQuery]);

  const deliveriesPageSize = 25;
  const employeeDeliveriesQuery = useInfiniteQuery({
    queryKey: eppKeys.employeeDeliveries(
      selectedEmployeeForDetail?.company_id || "",
      selectedEmployeeForDetail?.id || "",
    ),
    queryFn: ({ pageParam }) =>
      getEmployeeEPPDeliveries(
        selectedEmployeeForDetail!.company_id,
        selectedEmployeeForDetail!.id,
        pageParam * deliveriesPageSize,
        deliveriesPageSize,
      ),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === deliveriesPageSize ? allPages.length : undefined,
    enabled: showDetailDialog && !!selectedEmployeeForDetail,
  });
  const activeEmployeeDeliveries = employeeDeliveriesQuery.data?.pages.flat() || [];

  const handleToggleSignature = async (delivery: EPPDelivery) => {
    if (visibleSignatureIds[delivery.id]) {
      setVisibleSignatureIds((current) => ({ ...current, [delivery.id]: false }));
      setSigUrls((current) => {
        const next = { ...current };
        delete next[delivery.id];
        return next;
      });
      return;
    }

    if (!delivery.signature_path) return;
    setLoadingSignatureIds((current) => ({ ...current, [delivery.id]: true }));
    try {
      const url = await getCachedSignatureUrl(delivery.signature_path);
      setSigUrls((current) => ({ ...current, [delivery.id]: url }));
      setVisibleSignatureIds((current) => ({ ...current, [delivery.id]: true }));
    } catch (error) {
      console.error("Error al cargar la firma de la entrega:", error);
      toast.error("No se pudo cargar la firma. Inténtalo nuevamente.");
    } finally {
      setLoadingSignatureIds((current) => ({ ...current, [delivery.id]: false }));
    }
  };

  const isActive = (emp: Employee) => emp.status !== "inactivo";
  const pendingByEmployee = useMemo(() => {
    const counts: Record<string, { total: number; pending: number }> = {};
    for (const delivery of deliveries) {
      const entry = (counts[delivery.employee_id] ||= { total: 0, pending: 0 });
      entry.total += 1;
      if (delivery.status !== "firmado") entry.pending += 1;
    }
    return counts;
  }, [deliveries]);

  // En escritorio la ficha vive al lado de la lista: siempre hay una abierta.
  const selected = selectedEmployeeForDetail
    ? employees.find((emp) => emp.id === selectedEmployeeForDetail.id) || selectedEmployeeForDetail
    : null;
  useEffect(() => {
    if (!isWide || loading || showDetailDialog) return;
    const next = selectedEmployeeForDetail || employees[0];
    if (next) handleOpenDetails(next);
    // handleOpenDetails se vuelve a crear en cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWide, loading, showDetailDialog, employees]);

  // La primera ficha llega junto con la lista. Después, cada ficha se muestra recién con su historial.
  const firstFileShown = useRef(false);
  const waitingFirstFile = !firstFileShown.current && isWide && employees.length > 0 && (!selected || employeeDeliveriesQuery.isLoading);
  useEffect(() => {
    if (!loading && !waitingFirstFile) firstFileShown.current = true;
  }, [loading, waitingFirstFile]);

  const signaturesText = (counts?: { total: number; pending: number }) => {
    if (!counts?.total) return tx("Sin entregas todavía", "No deliveries yet");
    const total = counts.total === 1 ? tx("1 entrega", "1 delivery") : tx(`${counts.total} entregas`, `${counts.total} deliveries`);
    if (!counts.pending) return counts.total === 1 ? tx(`${total}, firmada`, `${total}, signed`) : tx(`${total}, todas firmadas`, `${total}, all signed`);
    return tx(
      `${total}, ${counts.pending === 1 ? "falta 1 firma" : `faltan ${counts.pending} firmas`}`,
      `${total}, ${counts.pending} ${counts.pending === 1 ? "signature" : "signatures"} missing`,
    );
  };

  const employeeStatus = (emp: Employee) => {
    const counts = pendingByEmployee[emp.id];
    if (!isActive(emp)) return <Status kind="off">{tx("Inactivo", "Inactive")}</Status>;
    if (counts?.pending)
      return (
        <Status kind="wait">
          {counts.pending === 1 ? tx("Falta 1 firma", "1 signature missing") : tx(`Faltan ${counts.pending} firmas`, `${counts.pending} signatures missing`)}
        </Status>
      );
    if (!counts?.total) return <Status kind="off">{tx("Sin entregas", "No deliveries")}</Status>;
    return <Status kind="ok">{tx("Al día", "Up to date")}</Status>;
  };

  const lastSigned = activeEmployeeDeliveries.find((delivery) => delivery.status === "firmado");
  const quickItem = eppItems.find((item) => item.id === quickEppId);

  const detail = selected && employeeDeliveriesQuery.isLoading ? <Loading className="min-h-[420px]" /> : selected && (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="text-balance text-[30px] font-semibold leading-[1.05] tracking-[-0.045em]">{selected.name}</h2>
          <p className="text-[15px] text-landing-soft">
            {[selected.job_title, selected.file_number && tx(`legajo ${selected.file_number}`, `file ${selected.file_number}`)].filter(Boolean).join(", ") ||
              `DNI ${selected.dni_cuil}`}
          </p>
        </div>
        {canManageOperarios && (
          <div className={isWide ? "flex shrink-0" : "mr-9 flex shrink-0"}>
            <IconButton label={tx("Editar operario", "Edit worker")} icon={Pencil} onClick={() => handleOpenEdit(selected)} />
            {isActive(selected) && (
              <IconButton label={tx("Dar de baja", "Deactivate worker")} icon={Trash2} onClick={() => handleDelete(selected.id, selected.name)} />
            )}
          </div>
        )}
      </div>
      {selected.job_description && <p className="text-[15px] text-landing-soft">{selected.job_description}</p>}

      {!isActive(selected) ? (
        <p className="rounded-2xl bg-landing-card p-5 text-[15px] text-landing-soft">
          {tx("Está dado de baja. Para entregarle EPP, volvé a ponerlo activo desde Editar.", "This worker is inactive. To deliver PPE, set them back to active from Edit.")}
        </p>
      ) : eppItems.length === 0 ? (
        <p className="rounded-2xl bg-landing-card p-5 text-[15px] text-landing-soft">
          {tx("Todavía no hay EPP en el inventario para entregar.", "There is no PPE in the inventory to deliver yet.")}
        </p>
      ) : (
        <div className="dark">
          <InkCard className="rounded-[22px] p-5">
            <form onSubmit={handleAddQuickDelivery} className="flex flex-col gap-4">
              <p className="text-sm text-landing-soft">{tx("Entregar EPP", "Deliver PPE")}</p>
              <Select value={quickEppId} onValueChange={setQuickEppId}>
                <SelectTrigger aria-label={tx("Elemento", "Item")}>
                  <SelectValue placeholder={tx("Elegí el elemento", "Choose the item")} />
                </SelectTrigger>
                <SelectContent>
                  {eppItems.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} ({tx(`quedan ${item.stock}`, `${item.stock} left`)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[15px]">{tx("Cantidad", "Quantity")}</span>
                <Stepper label={tx("Cantidad", "Quantity")} min={1} value={quickQty} onChange={setQuickQty} />
              </div>
              {quickItem && quickQty > quickItem.stock && (
                <Status kind="warn" className="whitespace-normal">{tx(`En stock quedan ${quickItem.stock}`, `Only ${quickItem.stock} in stock`)}</Status>
              )}
              <Input
                aria-label={tx("Notas (opcional)", "Notes (optional)")}
                placeholder={tx("Notas: reemplazo, desgaste (opcional)", "Notes: replacement, wear (optional)")}
                value={quickNotes}
                onChange={(e) => setQuickNotes(e.target.value)}
              />
              <Button type="submit" size="lg" disabled={savingQuickDelivery} className="w-full">
                {savingQuickDelivery ? tx("Registrando...", "Recording...") : tx("Registrar y firmar", "Record and sign")}
              </Button>
            </form>
          </InkCard>
        </div>
      )}

      <section className="rounded-2xl bg-landing-card px-5 pb-2 pt-5">
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 pb-3.5">
          <h3 className="font-semibold">{tx("Historial", "History")}</h3>
          <span className="text-sm text-landing-muted">{signaturesText(pendingByEmployee[selected.id])}</span>
        </div>
        {employeeDeliveriesQuery.isError ? (
          <div className="flex flex-col items-start gap-3 border-t border-landing-line py-5">
            <Status kind="warn">{tx("No pudimos cargar el historial", "We could not load the history")}</Status>
            <Button size="sm" variant="outline" onClick={() => employeeDeliveriesQuery.refetch()}>{tx("Reintentar", "Try again")}</Button>
          </div>
        ) : activeEmployeeDeliveries.length === 0 ? (
          <p className="border-t border-landing-line py-5 text-[15px] text-landing-soft">{tx("Todavía no recibió EPP.", "No PPE received yet.")}</p>
        ) : (
          <>
            <ul>
              {activeEmployeeDeliveries.map((del) => {
                const signed = del.status === "firmado";
                const visible = visibleSignatureIds[del.id] && sigUrls[del.id];
                return (
                  <li key={del.id} className="flex flex-col gap-3 border-t border-landing-line py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <TwoLines
                        className="text-[15px]"
                        title={`${del.epp_item?.name || "EPP"}, ${del.quantity}`}
                        sub={[shortDate(del.delivery_date), del.notes, del.worker_observations && tx(`Observación del trabajador: ${del.worker_observations}`, `Worker's remark: ${del.worker_observations}`)].filter(Boolean).join(". ")}
                      />
                      {signed ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <Status kind="ok">{tx("Firmada", "Signed")}</Status>
                          {del.signature_path && (
                            <IconButton
                              label={visible ? tx("Ocultar firma", "Hide signature") : tx("Ver firma", "View signature")}
                              icon={visible ? EyeOff : Eye}
                              disabled={loadingSignatureIds[del.id]}
                              onClick={() => handleToggleSignature(del)}
                            />
                          )}
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1">
                          <IconButton label={tx("Anular entrega", "Void delivery")} icon={Trash2} onClick={() => setDeliveryToVoid(del)} />
                          <Button size="sm" onClick={() => handleOpenSignature(del)}>{tx("Firmar", "Sign")}</Button>
                        </div>
                      )}
                    </div>
                    {visible && (
                      <img src={sigUrls[del.id]} loading="lazy" decoding="async" alt={tx("Firma del trabajador", "Worker's signature")} className="h-24 w-full rounded-xl bg-white object-contain p-2" />
                    )}
                  </li>
                );
              })}
            </ul>
            {employeeDeliveriesQuery.hasNextPage && (
              <Button
                variant="ghost"
                className="mb-2 w-full"
                disabled={employeeDeliveriesQuery.isFetchingNextPage}
                onClick={() => employeeDeliveriesQuery.fetchNextPage()}
              >
                {employeeDeliveriesQuery.isFetchingNextPage ? tx("Cargando...", "Loading...") : tx("Ver entregas anteriores", "See earlier deliveries")}
              </Button>
            )}
          </>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => handleOpenPreview(selected)}>
          <FileDown aria-hidden="true" />
          {tx("Planilla 299", "Form 299")}
        </Button>
        {lastSigned && (
          <Button asChild variant="outline">
            <Link to={`/verificar-constancia/${lastSigned.id}`} target="_blank">{tx("Ver última constancia", "View latest record")}</Link>
          </Button>
        )}
      </div>
    </div>
  );

  const employeeFields = (
    <div className="flex flex-col gap-5">
      <Field label={tx("Nombre completo", "Full name")} htmlFor="emp-name">
        <Input id="emp-name" required placeholder={tx("Ej: Juan Pérez", "e.g. John Doe")} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={tx("DNI o CUIL", "ID number")} htmlFor="emp-dni">
          <Input id="emp-dni" required placeholder="20-12345678-9" value={dniCuil} onChange={(e) => setDniCuil(e.target.value)} />
        </Field>
        <Field label={tx("Legajo (opcional)", "File number (optional)")} htmlFor="emp-file">
          <Input id="emp-file" placeholder={tx("Ej: 1045", "e.g. 1045")} value={fileNumber} onChange={(e) => setFileNumber(e.target.value)} />
        </Field>
        <Field label={tx("Puesto", "Job title")} htmlFor="emp-job">
          <Input id="emp-job" placeholder={tx("Ej: Oficial carpintero", "e.g. Carpenter")} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </Field>
        <Field label={tx("Teléfono", "Phone")} htmlFor="emp-phone">
          <Input id="emp-phone" type="tel" placeholder="+54 9 387 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <Field label={tx("Descripción del puesto", "Job description")} htmlFor="emp-desc">
        <Textarea
          id="emp-desc"
          placeholder={tx("Ej: excavación manual y movimiento de suelos en obra", "e.g. manual excavation and earthmoving on site")}
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
        />
      </Field>
      <Field label={tx("EPP que necesita para el puesto", "PPE required for the job")} htmlFor="emp-epps">
        <Textarea
          id="emp-epps"
          placeholder={tx("Ej: casco, botines con puntera, protector auditivo", "e.g. hard hat, safety boots, hearing protection")}
          value={requiredEpps}
          onChange={(e) => setRequiredEpps(e.target.value)}
        />
      </Field>
      {isOpenEdit && (
        <Field label={tx("Estado", "Status")} htmlFor="emp-status">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id="emp-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="activo">{tx("Activo", "Active")}</SelectItem>
              <SelectItem value="inactivo">{tx("Inactivo", "Inactive")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      )}
    </div>
  );

  const previewData = [
    [tx("Razón social", "Company"), previewCompany?.name || profile?.company_name],
    ["CUIT", previewCompany?.cuit || profile?.company_cuit],
    [tx("Dirección", "Address"), [previewCompany?.address, previewCompany?.city, previewCompany?.state, previewCompany?.zip_code && `CP ${previewCompany.zip_code}`].filter(Boolean).join(", ")],
    [tx("Trabajador", "Worker"), previewEmployee?.name],
    ["DNI", previewEmployee?.dni_cuil],
    [tx("Puesto", "Job"), previewEmployee?.job_description || previewEmployee?.job_title],
    [tx("EPP necesario", "Required PPE"), previewEmployee?.required_epps],
  ];
  const paperCell = "border border-[#101312] px-2 py-1.5";

  return (
    <AppLayout>
      <Page loading={loading || waitingFirstFile}>
        <PageHeader
          title={tx("Operarios", "Workers")}
          description={tx("A quién le entregaste, qué recibió y qué falta firmar.", "Who received PPE, what they got and what is still unsigned.")}
          actions={
            canManageOperarios && (
              <>
                <Button variant="outline" onClick={() => setIsOpenExcelModal(true)}>
                  <FileSpreadsheet aria-hidden="true" />
                  {tx("Importar Excel", "Import Excel")}
                </Button>
                <Button onClick={handleOpenAdd}>
                  <Plus aria-hidden="true" />
                  {tx("Nuevo operario", "New worker")}
                </Button>
              </>
            )
          }
        />

        {employees.length === 0 ? (
          <Rise delay={0.08} className="flex flex-col gap-6">
            <div className="w-[220px]"><Blocks total={24} on={0} /></div>
            <EmptyState
              className="py-0"
              title={tx("Cargá a tu primer operario", "Add your first worker")}
              description={tx("Podés sumarlos de a uno o traer toda la lista desde un Excel.", "Add them one by one or bring the whole list from an Excel file.")}
              action={canManageOperarios && <Button onClick={handleOpenAdd}><Plus aria-hidden="true" />{tx("Nuevo operario", "New worker")}</Button>}
            />
          </Rise>
        ) : (
          <Rise delay={0.08}>
            <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
              <section className="flex min-w-0 flex-col gap-5">
                <SearchField
                  className="flex-none"
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder={tx("Buscar por nombre, DNI o cargo", "Search by name, ID or job")}
                />
                {filteredEmployees.length === 0 ? (
                  <EmptyState
                    title={tx("Nadie coincide con la búsqueda", "No one matches the search")}
                    action={<Button variant="outline" onClick={() => setSearchQuery("")}>{tx("Ver todos", "Show everyone")}</Button>}
                  />
                ) : (
                  <ul>
                    {filteredEmployees.map((emp) => {
                      const open = isWide && selected?.id === emp.id;
                      return (
                        <li key={emp.id}>
                          <button
                            type="button"
                            aria-pressed={isWide ? open : undefined}
                            onClick={() => handleOpenDetails(emp)}
                            className={cn(
                              "flex w-full flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-[18px] text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-landing-ink",
                              open ? "rounded-2xl border-transparent bg-landing-stage" : "border-landing-line hover:bg-landing-stage/50",
                            )}
                          >
                            <span className="flex min-w-0 flex-[1_1_200px] flex-col gap-[3px]">
                              <span className="text-[19px] font-semibold tracking-[-0.025em]">{emp.name}</span>
                              <span className="text-sm text-landing-muted">{emp.job_title || tx("Sin puesto cargado", "No job title")}</span>
                            </span>
                            <span className="flex flex-[0_0_150px] flex-col gap-[3px] tabular-nums">
                              <span className="text-[15px]">DNI {emp.dni_cuil}</span>
                              <span className="text-sm text-landing-muted">{emp.file_number ? tx(`Legajo ${emp.file_number}`, `File ${emp.file_number}`) : tx("Sin legajo", "No file number")}</span>
                            </span>
                            <span className="flex-[0_0_132px]">{employeeStatus(emp)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
              {isWide && selected && (
                <aside aria-label={tx(`Ficha de ${selected.name}`, `${selected.name}'s file`)} className="rounded-[28px] bg-landing-stage p-7">
                  {detail}
                </aside>
              )}
            </div>
          </Rise>
        )}
      </Page>

      <Dialog open={!isWide && showDetailDialog && !!selected} onOpenChange={handleDetailDialogChange}>
        <DialogContent className="bg-landing-stage">
          <DialogTitle className="sr-only">{selected?.name}</DialogTitle>
          <DialogDescription className="sr-only">{tx("Ficha del trabajador", "Worker file")}</DialogDescription>
          {detail}
        </DialogContent>
      </Dialog>

      <Dialog
        open={isOpenAdd || isOpenEdit}
        onOpenChange={(open) => {
          if (open) return;
          setIsOpenAdd(false);
          setIsOpenEdit(false);
        }}
      >
        <DialogContent className="max-w-[660px]">
          <form onSubmit={isOpenEdit ? handleSaveEdit : handleSaveAdd} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{isOpenEdit ? tx("Editar operario", "Edit worker") : tx("Nuevo operario", "New worker")}</DialogTitle>
              <DialogDescription>{tx("Estos datos van en su planilla 299.", "These details go on their Form 299.")}</DialogDescription>
            </DialogHeader>
            {employeeFields}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setIsOpenAdd(false); setIsOpenEdit(false); }}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit">{isOpenEdit ? tx("Guardar cambios", "Save changes") : tx("Registrar operario", "Add worker")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={showPreviewDialog} onOpenChange={handlePreviewDialogChange}>
        <DialogContent className="max-w-[980px]">
          {previewLoading || !previewEmployee ? (
            <>
              <DialogTitle className="sr-only">{tx("Planilla 299", "Form 299")}</DialogTitle>
              <DialogDescription className="sr-only">{tx("Preparando la planilla.", "Preparing the form.")}</DialogDescription>
              <Loading />
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{tx(`Planilla 299 de ${previewEmployee?.name || ""}`, `Form 299 for ${previewEmployee?.name || ""}`)}</DialogTitle>
                <DialogDescription>
                  {previewDeliveries.length === 1
                      ? tx("1 entrega firmada.", "1 signed delivery.")
                      : tx(`${previewDeliveries.length} entregas firmadas.`, `${previewDeliveries.length} signed deliveries.`)}
                </DialogDescription>
              </DialogHeader>
              {previewDeliveries.length === 0 ? (
                <EmptyState
                  className="py-6"
                  title={tx("Todavía no hay entregas firmadas", "No signed deliveries yet")}
                  description={tx("La planilla se arma con las entregas que el trabajador ya firmó.", "The form is built from the deliveries the worker has already signed.")}
                />
              ) : (
                <div className="overflow-x-auto rounded-md ring-1 ring-inset ring-landing-line">
                  <div className="min-w-[760px] bg-white p-8 text-[13px] text-[#101312]">
                    <div className="flex border border-[#101312]">
                      <p className="flex-1 p-3.5 text-[15px] font-semibold leading-snug">
                        Constancia de entrega de ropa de trabajo y elementos de protección personal
                        <span className="block text-[13px] font-normal">Resolución SRT 299/2011</span>
                      </p>
                      <div className="flex w-[170px] items-center justify-center border-l border-[#101312] p-2 text-center font-semibold">
                        {previewCompany?.logo_url ? (
                          <img src={previewCompany.logo_url} alt="" className="h-12 w-full object-contain" />
                        ) : (
                          previewCompany?.name || profile?.company_name
                        )}
                      </div>
                    </div>
                    <dl className="grid grid-cols-2 border-l border-[#101312]">
                      {previewData.map(([label, value]) => (
                        <div key={label} className="border-b border-r border-[#101312] px-2.5 py-2">
                          <dt className="inline text-[#4B524F]">{label}: </dt>
                          <dd className="inline">{value || "-"}</dd>
                        </div>
                      ))}
                    </dl>
                    <table className="mt-4 w-full border-collapse">
                      <thead>
                        <tr>
                          {["N°", "Elemento", "Modelo", "Marca", "Certificado", "Cant.", "Fecha", "Firma"].map((column) => (
                            <th key={column} scope="col" className={cn(paperCell, "text-left font-semibold")}>{column}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {previewDeliveries.map((del, index) => (
                          <tr key={del.id}>
                            <td className={cn(paperCell, "text-center")}>{index + 1}</td>
                            <td className={paperCell}>{del.epp_item?.name || "-"}{del.worker_observations && <span className="block text-[#4B524F]">Observación del trabajador: {del.worker_observations}</span>}</td>
                            <td className={paperCell}>{del.epp_item?.type_model || "-"}</td>
                            <td className={paperCell}>{del.epp_item?.brand || "-"}</td>
                            <td className={cn(paperCell, "text-center")}>{del.epp_item?.certified || "-"}</td>
                            <td className={cn(paperCell, "text-center")}>{del.quantity}</td>
                            <td className={cn(paperCell, "whitespace-nowrap")}>{shortDate(del.delivery_date, true)}</td>
                            <td className={cn(paperCell, "w-[110px] text-center")}>
                              {visibleSignatureIds[del.id] && sigUrls[del.id] ? (
                                <img src={sigUrls[del.id]} loading="lazy" decoding="async" alt="Firma" className="mx-auto h-9 object-contain" />
                              ) : (
                                <button
                                  type="button"
                                  disabled={loadingSignatureIds[del.id]}
                                  onClick={() => handleToggleSignature(del)}
                                  className="min-h-9 whitespace-nowrap font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#101312]"
                                >
                                  {loadingSignatureIds[del.id] ? tx("Cargando...", "Loading...") : tx("Ver firma", "View")}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => handlePreviewDialogChange(false)}>{tx("Cerrar", "Close")}</Button>
                {previewDeliveries.length > 0 && (
                  <Button onClick={handleDownloadFromPreview}>
                    <Download aria-hidden="true" />
                    {tx("Descargar PDF", "Download PDF")}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ExcelImportModal open={isOpenExcelModal} onOpenChange={setIsOpenExcelModal} type="employees" companyId={companyId || ""} onSuccess={loadData} />

      <SignaturePad
        open={showSignatureDialog}
        onOpenChange={setShowSignatureDialog}
        employeeName={deliveryToSign?.employee?.name || selected?.name}
        item={itemOf(deliveryToSign)}
        quantity={deliveryToSign?.quantity}
        onSave={handleSaveSignature}
        onCancel={() => setShowSignatureDialog(false)}
      />
      <AffidavitModal
        open={showAffidavitDialog}
        employeeName={pendingDeliveryToSign?.employee?.name || selected?.name || tx("Operario", "Worker")}
        onAccept={handleAcceptAffidavit}
        onCancel={() => setShowAffidavitDialog(false)}
      />
      <SignedReceipt delivery={signedDelivery} onClose={() => setSignedDelivery(null)} />

      <AlertDialog open={!!empToDelete} onOpenChange={(open) => !open && setEmpToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx(`¿Dar de baja a ${empToDelete?.name}?`, `Deactivate ${empToDelete?.name}?`)}</AlertDialogTitle>
            <AlertDialogDescription>
              {tx(
                "Queda como inactivo. Sus entregas y sus firmas siguen guardadas, y podés volver a activarlo.",
                "They will be marked as inactive. Their deliveries and signatures are kept, and you can reactivate them.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("Cancelar", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-landing-warn text-landing-paper hover:bg-landing-warn/85" onClick={confirmDeleteEmp}>{tx("Dar de baja", "Deactivate")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deliveryToVoid} onOpenChange={(open) => !open && setDeliveryToVoid(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx("¿Anular esta entrega?", "Void this delivery?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deliveryToVoid && tx(
                `${itemOf(deliveryToVoid) || "EPP"}, ${deliveryToVoid.quantity}. Todavía no se firmó, así que se borra y el stock no cambia.`,
                `${itemOf(deliveryToVoid) || "PPE"}, ${deliveryToVoid.quantity}. It is not signed yet, so it is deleted and stock does not change.`,
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("Volver", "Go back")}</AlertDialogCancel>
            <AlertDialogAction className="bg-landing-warn text-landing-paper hover:bg-landing-warn/85" onClick={handleVoidDelivery}>{tx("Anular entrega", "Void delivery")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
