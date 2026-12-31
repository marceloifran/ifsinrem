import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, QrCode, Truck } from "lucide-react";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import {
  Bar,
  BigNumber,
  Blocks,
  DialogSplit,
  Field,
  IconButton,
  inkButton,
  InkCard,
  InkRow,
  LoadingRows,
  Page,
  PageHeader,
  Rise,
  SectionTitle,
  splitDialog,
  Status,
  Stepper,
  TwoLines,
  useMovementLabel,
  useShortDate,
  useTx,
} from "@/components/app/kit";
import { AffidavitModal } from "@/components/AffidavitModal";
import { SignaturePad } from "@/components/SignaturePad";
import { SignedReceipt, type SignedDelivery } from "@/components/SignedReceipt";
import { NewTransferDialog } from "@/components/transfers/NewTransferDialog";
import { TransferDetailDialog } from "@/components/transfers/TransferDetailDialog";
import { isInTransit } from "@/components/transfers/transferStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { useLanguage } from "@/contexts/LanguageContext";
import {
  getCachedSignatureUrl,
  hasWorkerSignedBefore,
  syncDelivery,
  useEmployees,
  useEPPItems,
  useEPPDeliveries,
  useSignatureAudit,
} from "@/hooks/useEPPData";
import {
  useOperationalLocations,
  useOperationalStock,
  useOperationalTransfers,
  useOperationalExceptions,
  useOperationalMovements,
  useInvalidateOperationalData,
} from "@/hooks/useOperationalData";
import { localDate } from "@/lib/localDate";
import { cn } from "@/lib/utils";
import {
  addEPPDelivery,
  signEPPDelivery,
  type EPPDelivery,
  type SignatureDetails,
} from "@/services/eppService";
import { checkRolePermission } from "@/services/permissionService";
import type { Transfer } from "@/types/inventory";

interface Task {
  id: string;
  kind: string;
  warn: boolean;
  what: string;
  detail: string;
  action: string;
  onClick: () => void;
}

const panel = "flex min-w-0 flex-col gap-[18px] rounded-2xl bg-landing-card p-6";

function PanelTop({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm text-landing-muted">
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

function SignatureSlot({ label }: { label: string }) {
  return (
    <div className="rounded-2xl bg-landing-card px-[18px] pb-3 pt-[18px] text-landing-muted">
      <div className="h-[72px] border-b border-dashed border-landing-edge" />
      <p className="pt-2 text-sm">{label}</p>
    </div>
  );
}

function PanelLoading() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-[18px]">
      <span className="h-3.5 w-1/2 rounded-lg bg-landing-line" />
      <span className="h-16 w-[70%] rounded-xl bg-landing-line" />
      <span className="h-10 w-full rounded-lg bg-landing-line" />
    </div>
  );
}

function DashboardLoading() {
  return (
    <>
      <div aria-hidden="true" className="grid gap-7 rounded-[28px] bg-landing-stage p-4 sm:p-9 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={panel}>
            <PanelLoading />
          </div>
        ))}
      </div>
      <LoadingRows rows={5} />
    </>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, profile, isAdmin, isLoading: authLoading } = useAuth();
  const { language } = useLanguage();
  const tx = useTx();
  const shortDate = useShortDate();
  const movementLabel = useMovementLabel();
  const companyId = profile?.company_id;

  // React Query queries (EPP Module)
  const { data: employees = [], isLoading: loadingEmployees } = useEmployees(companyId);
  const { data: eppItems = [], isLoading: loadingItems } = useEPPItems(companyId);
  const { data: deliveries = [], isLoading: loadingDeliveries } = useEPPDeliveries(companyId);

  const { data: locations = [], isLoading: loadingLocations } = useOperationalLocations(companyId);
  const { data: locationStock = [], isLoading: loadingStock } = useOperationalStock(companyId);
  const { data: transfers = [], isLoading: loadingTransfers } = useOperationalTransfers(companyId);
  const { data: exceptions = [], isLoading: loadingExceptions } = useOperationalExceptions(companyId);
  const { data: movements = [], isLoading: loadingMovements } = useOperationalMovements(companyId, 6);
  const refreshOperationalData = useInvalidateOperationalData(companyId);

  // Transfer Modals
  const [isNewTransferOpen, setIsNewTransferOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState<Transfer | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // EPP Delivery Dialog states
  const [showDeliveryDialog, setShowDeliveryDialog] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [selectedEppId, setSelectedEppId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  // Signature states
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [deliveryToSign, setDeliveryToSign] = useState<EPPDelivery | null>(null);
  const [showAffidavitDialog, setShowAffidavitDialog] = useState(false);
  const [pendingDeliveryToSign, setPendingDeliveryToSign] = useState<EPPDelivery | null>(null);
  const [acceptedStatement, setAcceptedStatement] = useState("");
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [signedDelivery, setSignedDelivery] = useState<SignedDelivery | null>(null);
  const [showAllTasks, setShowAllTasks] = useState(false);

  // Signature preview
  const [viewSignatureUrl, setViewSignatureUrl] = useState<string | null>(null);
  const [loadingSigId, setLoadingSigId] = useState<string | null>(null);

  const signatureAudit = useSignatureAudit(showSignatureDialog);

  const handleViewSignature = async (del: EPPDelivery) => {
    if (!del.signature_path) return;
    try {
      setLoadingSigId(del.id);
      const url = await getCachedSignatureUrl(del.signature_path);
      setViewSignatureUrl(url);
    } catch (err) {
      toast.error("Error al cargar la firma");
    } finally {
      setLoadingSigId(null);
    }
  };

  // EPP Delivery Creation
  const handleCreateDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !selectedEmployeeId || !selectedEppId) {
      toast.error(tx("Elegí un trabajador y un elemento.", "Choose a worker and an item."));
      return;
    }

    setSavingDelivery(true);
    try {
      const signedBefore = hasWorkerSignedBefore(companyId, selectedEmployeeId);
      const created = await addEPPDelivery(companyId, {
        employee_id: selectedEmployeeId,
        epp_item_id: selectedEppId,
        delivery_date: localDate(),
        quantity,
        supervisor_id: user?.id,
        notes: notes.trim() || undefined,
        status: "pendiente",
      });
      setShowDeliveryDialog(false);
      setSelectedEmployeeId("");
      setSelectedEppId("");
      setQuantity(1);
      setNotes("");
      void syncDelivery(created);
      void refreshOperationalData();
      openSignature(created, await signedBefore);
    } catch (err) {
      console.error("Error al registrar entrega EPP:", err);
      toast.error(err instanceof Error ? err.message : "Error al crear la entrega.");
    } finally {
      setSavingDelivery(false);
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

  const handleSignClick = async (del: EPPDelivery) => openSignature(del, await hasWorkerSignedBefore(del.company_id, del.employee_id));

  const handleAffidavitAccepted = (statement: string) => {
    setAcceptedStatement(statement);
    setShowAffidavitDialog(false);
    if (pendingDeliveryToSign) {
      setDeliveryToSign(pendingDeliveryToSign);
      setShowSignatureDialog(true);
      setPendingDeliveryToSign(null);
    }
  };

  const handleSaveSignature = async (signatureDataUrl: string, details: SignatureDetails) => {
    if (!deliveryToSign) return;
    try {
      const signed = await signEPPDelivery(deliveryToSign.id, signatureDataUrl, signatureAudit.current, { ...details, statement: [acceptedStatement, details.statement].filter(Boolean).join(" ") });
      setShowSignatureDialog(false);
      setSignedDelivery({ id: deliveryToSign.id, employeeName: employeeOf(deliveryToSign), detail: detailOf(deliveryToSign) });
      setDeliveryToSign(null);
      void syncDelivery(signed);
      void refreshOperationalData();
    } catch (err) {
      console.error("Error al guardar firma:", err);
      toast.error(`${tx("No se guardó la firma. Probá de nuevo.", "The signature was not saved. Try again.")} ${err instanceof Error ? err.message : ""}`);
    }
  };

  const canManageTransfers = checkRolePermission(profile?.role || (isAdmin ? "admin" : "supervisor"), "manage_transfers", companyId);

  const kpis = useMemo(() => {
    const totalDeliveries = deliveries.length;
    const signedDeliveries = deliveries.filter((d) => d.status === "firmado").length;
    return {
      totalDeliveries,
      signedDeliveries,
      complianceRate: totalDeliveries > 0 ? Math.round((signedDeliveries / totalDeliveries) * 100) : 100,
      totalPhysicalUnits: locationStock.reduce((acc, s) => acc + (s.quantity || 0), 0) || eppItems.reduce((acc, i) => acc + (i.stock || 0), 0),
    };
  }, [deliveries, locationStock, eppItems]);

  const siteStock = useMemo(
    () =>
      locations
        .map((loc) => ({
          id: loc.id,
          name: loc.name,
          units: locationStock.filter((row) => row.location_id === loc.id).reduce((acc, row) => acc + (row.quantity || 0), 0),
        }))
        .sort((a, b) => b.units - a.units),
    [locations, locationStock],
  );

  const unsigned = useMemo(() => deliveries.filter((d) => d.status === "pendiente"), [deliveries]);

  // Critical stock alerts (<= 5 units)
  const stockAlerts = useMemo(() => {
    return eppItems.filter((item) => item.stock <= 5);
  }, [eppItems]);

  const employeeOf = (del: EPPDelivery) => employees.find((e) => e.id === del.employee_id)?.name || del.employee?.name || tx("Operario", "Worker");
  const itemOf = (del: EPPDelivery) => eppItems.find((i) => i.id === del.epp_item_id)?.name || del.epp_item?.name || tx("EPP", "PPE");
  const detailOf = (del: EPPDelivery) => `${itemOf(del)}, ${del.quantity}`;

  // Lo que espera a alguien: diferencias, stock crítico, envíos por recibir y firmas.
  const tasks: Task[] = [
    ...exceptions.map((ex) => {
      const trf = transfers.find((item) => item.id === ex.transfer_id);
      return {
        id: `ex-${ex.id}`,
        kind: tx("Discrepancia", "Difference"),
        warn: true,
        what: tx(`Llegaron ${ex.actual_qty} de ${ex.declared_qty}: ${ex.item_name}`, `${ex.actual_qty} of ${ex.declared_qty} arrived: ${ex.item_name}`),
        detail: trf ? `${trf.tracking_code}, ${trf.destination_location_name}` : "",
        action: tx("Revisar", "Review"),
        onClick: () => {
          if (!trf) return navigate("/transferencias");
          setSelectedTransfer(trf);
          setIsDetailOpen(true);
        },
      };
    }),
    ...stockAlerts.map((item) => ({
      id: `st-${item.id}`,
      kind: tx("Stock mínimo", "Low stock"),
      warn: true,
      what: item.stock === 0 ? tx(`Sin stock: ${item.name}`, `Out of stock: ${item.name}`) : tx(`Quedan ${item.stock}: ${item.name}`, `${item.stock} left: ${item.name}`),
      detail: tx("Entre todas las sedes", "Across all sites"),
      action: tx("Gestionar", "Manage"),
      onClick: () => navigate("/inventario"),
    })),
    ...transfers.filter(isInTransit).map((trf) => ({
      id: `tr-${trf.id}`,
      kind: tx("Recepción", "Reception"),
      warn: false,
      what: tx(`${trf.total_units_dispatched || 0} unidades en camino a ${trf.destination_location_name}`, `${trf.total_units_dispatched || 0} units on the way to ${trf.destination_location_name}`),
      detail: trf.tracking_code,
      action: tx("Recibir", "Receive"),
      onClick: () => navigate(`/recepcion/${trf.tracking_code}`),
    })),
    ...unsigned.map((del) => ({
      id: `de-${del.id}`,
      kind: tx("Firma", "Signature"),
      warn: false,
      what: employeeOf(del),
      detail: detailOf(del),
      action: tx("Firmar", "Sign"),
      onClick: () => handleSignClick(del),
    })),
  ];

  // Cada bloque aparece cuando llegan sus datos. Con una entrega ya se sabe que la empresa no es nueva.
  const loadingBasics = authLoading || !companyId || loadingEmployees || loadingItems || loadingDeliveries;
  const isLoading = loadingBasics && deliveries.length === 0;
  const loadingSites = loadingLocations || loadingStock || loadingItems;
  const loadingTasks = loadingBasics || loadingLocations || loadingTransfers || loadingExceptions;
  const isNew = !loadingBasics && employees.length === 0 && eppItems.length === 0 && deliveries.length === 0;
  const setup: Task[] = [
    ...(locations.length === 0
      ? [{ id: "loc", kind: tx("Sedes", "Sites"), warn: false, what: tx("Cargá tu primera ubicación", "Add your first location"), detail: tx("Depósito, planta, obra o pañol", "Warehouse, plant, site or toolroom"), action: tx("Cargar", "Add"), onClick: () => navigate("/ubicaciones") }]
      : []),
    { id: "item", kind: tx("Inventario", "Inventory"), warn: false, what: tx("Sumá los EPP que entregás", "Add the PPE you hand out"), detail: tx("De a uno o desde un Excel", "One by one or from Excel"), action: tx("Cargar", "Add"), onClick: () => navigate("/inventario") },
    { id: "emp", kind: tx("Operarios", "Workers"), warn: false, what: tx("Cargá a tu primer operario", "Add your first worker"), detail: tx("De a uno o desde un Excel", "One by one or from Excel"), action: tx("Cargar", "Add"), onClick: () => navigate("/operarios") },
  ];
  const visibleTasks = isNew ? setup : showAllTasks ? tasks : tasks.slice(0, 7);
  const nextToSign = unsigned[0];
  const today = new Date().toLocaleDateString(language === "en" ? "en-US" : "es-AR", { weekday: "long", day: "numeric", month: "long" });
  const maxSiteStock = Math.max(1, ...siteStock.map((site) => site.units));
  const selectedItem = eppItems.find((item) => item.id === selectedEppId);
  const selectedEmployee = employees.find((emp) => emp.id === selectedEmployeeId);
  const missingSignatures = kpis.totalDeliveries - kpis.signedDeliveries;

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={
            loadingTasks
              ? "Dashboard"
              : isNew
                ? tx("Empecemos por lo básico", "Let's start with the basics")
                : tasks.length === 0
                  ? tx("Estás al día", "You're all caught up")
                  : tx(`Tenés ${tasks.length} ${tasks.length === 1 ? "pendiente" : "pendientes"}`, `You have ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`)
          }
          description={`${profile?.company_name ? `${profile.company_name}. ` : ""}${today.charAt(0).toUpperCase()}${today.slice(1)}.`}
          actions={
            <>
              {canManageTransfers && <Button variant="outline" onClick={() => setIsNewTransferOpen(true)}><Truck aria-hidden="true" /> {tx("Nuevo despacho", "New dispatch")}</Button>}
              <Button variant="outline" onClick={() => navigate("/recepcion")}><QrCode aria-hidden="true" /> {tx("Recepción QR", "QR reception")}</Button>
              <Button onClick={() => setShowDeliveryDialog(true)}>{tx("Entregar EPP", "Deliver PPE")}</Button>
            </>
          }
        />

        {isLoading ? (
          <DashboardLoading />
        ) : (
          <>
            {!isNew && (
              <Rise delay={0.08} className="lg:mt-12">
                <section className="grid items-center gap-5 rounded-[28px] bg-landing-stage p-4 sm:p-7 lg:grid-cols-3 lg:gap-7 lg:p-9">
                  <div className={panel}>
                    <PanelTop left={tx("Entregas firmadas", "Signed deliveries")} right={tx("Total histórico", "All time")} />
                    {kpis.totalDeliveries === 0 ? (
                      <p className="text-xl font-semibold tracking-[-0.03em]">{tx("Todavía no hay entregas", "No deliveries yet")}</p>
                    ) : (
                      <>
                        <BigNumber value={`${kpis.complianceRate}%`} unit={tx(`${kpis.signedDeliveries} de ${kpis.totalDeliveries}`, `${kpis.signedDeliveries} of ${kpis.totalDeliveries}`)} />
                        <Blocks total={kpis.totalDeliveries} on={kpis.signedDeliveries} tone="green" />
                        <span className="text-sm text-landing-muted">
                          {missingSignatures === 0 ? tx("Todas tienen firma", "All of them are signed") : tx(`${missingSignatures === 1 ? "Falta 1 firma" : `Faltan ${missingSignatures} firmas`}`, `${missingSignatures} ${missingSignatures === 1 ? "signature" : "signatures"} missing`)}
                        </span>
                      </>
                    )}
                  </div>

                  <InkCard className="order-first lg:order-none lg:-mt-[84px] lg:mb-9 lg:self-end">
                    {nextToSign ? (
                      <>
                        <div className="flex flex-col gap-1">
                          <span className="text-sm text-[#B4BAB7]">{tx("Próxima firma", "Next signature")}</span>
                          <span className="text-[23px] font-semibold leading-tight tracking-[-0.03em]">{employeeOf(nextToSign)}</span>
                        </div>
                        <InkRow value={nextToSign.quantity}>{itemOf(nextToSign)}</InkRow>
                        <SignatureSlot label={tx("Firma del trabajador", "Worker's signature")} />
                        <Button className={inkButton} onClick={() => handleSignClick(nextToSign)}>{tx("Firmar en obra", "Sign on site")}</Button>
                      </>
                    ) : (
                      <>
                        <div className="flex flex-col gap-1">
                          <span className="text-sm text-[#B4BAB7]">{tx("Firmas", "Signatures")}</span>
                          <span className="text-[23px] font-semibold leading-tight tracking-[-0.03em]">{tx("No falta ninguna", "None missing")}</span>
                        </div>
                        <SignatureSlot label={tx("La próxima entrega se firma acá", "The next delivery is signed here")} />
                        <Button className={inkButton} onClick={() => setShowDeliveryDialog(true)}>{tx("Entregar EPP", "Deliver PPE")}</Button>
                      </>
                    )}
                  </InkCard>

                  <div className={panel}>
                    {loadingSites ? (
                      <PanelLoading />
                    ) : (
                      <>
                        <PanelTop left={tx("Stock", "Stock")} right={tx(`${locations.length} ${locations.length === 1 ? "sede" : "sedes"}`, `${locations.length} ${locations.length === 1 ? "site" : "sites"}`)} />
                        <BigNumber value={kpis.totalPhysicalUnits} unit={tx("unidades", "units")} />
                        <div className="flex flex-col gap-3">
                          {siteStock.slice(0, 4).map((site) => (
                            <Link key={site.id} to={`/inventario?location=${site.id}`} className="flex flex-col gap-[7px] rounded-md text-sm hover:text-landing-soft">
                              <span className="flex justify-between gap-3"><span className="truncate">{site.name}</span><span className="tabular-nums">{site.units}</span></span>
                              <Bar value={(site.units / maxSiteStock) * 100} className="h-1.5" />
                            </Link>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </section>
              </Rise>
            )}

            {loadingTasks ? (
              <LoadingRows rows={5} />
            ) : visibleTasks.length > 0 && (
              <Rise delay={0.16}>
                <SectionTitle
                  action={!isNew && tasks.length > 7 && (
                    <Button variant="ghost" size="sm" onClick={() => setShowAllTasks(!showAllTasks)}>
                      {showAllTasks ? tx("Ver menos", "Show less") : tx(`Ver los ${tasks.length}`, `Show all ${tasks.length}`)}
                    </Button>
                  )}
                >
                  {isNew ? tx("Primeros pasos", "First steps") : tx("Para resolver", "To do")}
                </SectionTitle>
                <ul className="border-t border-landing-line">
                  {visibleTasks.map((task) => (
                    <li key={task.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-landing-line py-4 last:border-b-0 lg:grid-cols-[120px_minmax(0,1fr)_minmax(0,270px)_110px]">
                      <span className={cn("col-start-1 text-sm", task.warn ? "text-landing-warn" : "text-landing-muted")}>{task.kind}</span>
                      <span className="col-start-1 min-w-0 text-balance text-[19px] font-medium leading-snug tracking-[-0.02em] lg:col-start-auto">{task.what}</span>
                      <span className="col-start-1 min-w-0 text-[15px] text-landing-soft lg:col-start-auto">{task.detail}</span>
                      <Button variant="outline" size="sm" className="col-start-2 row-span-3 row-start-1 justify-self-end lg:col-start-auto lg:row-span-1 lg:row-start-auto" onClick={task.onClick} aria-label={`${task.action}: ${task.what}`}>
                        {task.action}
                      </Button>
                    </li>
                  ))}
                </ul>
              </Rise>
            )}

            {!isNew && (
              <div className="grid gap-x-14 gap-y-11 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <section className="min-w-0">
                  <SectionTitle action={<Button variant="ghost" size="sm" onClick={() => navigate("/operarios")}>{tx("Ver operarios", "View workers")}</Button>}>{tx("Últimas entregas", "Latest deliveries")}</SectionTitle>
                  {deliveries.length === 0 ? (
                    <p className="border-t border-landing-line py-5 text-landing-soft">{tx("Las entregas que registres van a aparecer acá.", "The deliveries you record will show up here.")}</p>
                  ) : (
                    <ul className="border-t border-landing-line">
                      {deliveries.slice(0, 5).map((del) => {
                        const emp = employees.find((e) => e.id === del.employee_id);
                        return (
                          <li key={del.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-landing-line py-[15px] text-[15px] last:border-b-0 sm:grid-cols-[minmax(0,3fr)_minmax(0,3fr)_70px_190px]">
                            <TwoLines title={employeeOf(del)} sub={emp?.dni_cuil && `DNI ${emp.dni_cuil}`} />
                            <span className="col-start-1 sm:col-start-auto">{detailOf(del)}</span>
                            <span className="col-start-1 text-landing-muted sm:col-start-auto">{shortDate(del.delivery_date)}</span>
                            <div className="col-start-2 row-span-3 row-start-1 flex items-center justify-end gap-1 sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                              {del.status === "firmado" ? (
                                <>
                                  <Status kind="ok">{tx("Firmada", "Signed")}</Status>
                                  {del.signature_path && <IconButton label={tx(`Ver firma de ${employeeOf(del)}`, `View signature of ${employeeOf(del)}`)} icon={Eye} disabled={loadingSigId === del.id} onClick={() => handleViewSignature(del)} />}
                                </>
                              ) : (
                                <Button size="sm" variant="outline" onClick={() => handleSignClick(del)}>{tx("Firmar", "Sign")}</Button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className="min-w-0">
                  <SectionTitle action={<Button variant="ghost" size="sm" onClick={() => navigate("/inventario?view=movements")}>{tx("Ver todo", "View all")}</Button>}>{tx("Actividad", "Activity")}</SectionTitle>
                  {loadingMovements ? (
                    <LoadingRows rows={5} />
                  ) : movements.length === 0 ? (
                    <p className="border-t border-landing-line py-5 text-landing-soft">{tx("Todavía no hay movimientos.", "No movements yet.")}</p>
                  ) : (
                    <ul className="border-t border-landing-line">
                      {movements.slice(0, 5).map((m) => (
                        <li key={m.id} className="flex justify-between gap-4 border-b border-landing-line py-[15px] text-[15px] last:border-b-0">
                          <TwoLines title={movementLabel(m.movement_type)} sub={`${m.quantity} ${m.item_name}`} />
                          <span className="whitespace-nowrap text-sm text-landing-muted">{shortDate(m.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </Page>

      <Dialog open={showDeliveryDialog} onOpenChange={setShowDeliveryDialog}>
        <DialogContent className={cn(splitDialog, "max-w-[900px]")}>
          <DialogSplit
            aside={
              <InkCard>
                <div className="flex flex-col gap-1">
                  <span className="text-sm text-[#B4BAB7]">{tx("Va a firmar", "Signed by")}</span>
                  <span className="text-[25px] font-semibold leading-[1.1] tracking-[-0.03em]">{selectedEmployee?.name || tx("Elegí un trabajador", "Choose a worker")}</span>
                </div>
                <InkRow value={quantity}>{selectedItem?.name || tx("Elegí un elemento", "Choose an item")}</InkRow>
                {selectedItem && (
                  <InkRow value={<span className={cn(selectedItem.stock < quantity && "text-[#F0A468]")}>{selectedItem.stock - quantity}</span>}>
                    <span className="text-[#B4BAB7]">{tx("Stock después", "Stock after")}</span>
                  </InkRow>
                )}
                <SignatureSlot label={tx("Firma del trabajador", "Worker's signature")} />
              </InkCard>
            }
          >
            <DialogHeader>
              <DialogTitle>{tx("Entregar EPP", "Deliver PPE")}</DialogTitle>
              <DialogDescription>{tx("Elegí quién recibe y qué se lleva. La firma viene después.", "Choose who receives it and what they take. The signature comes next.")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateDelivery} className="flex flex-1 flex-col gap-5">
              <Field label={tx("Trabajador", "Worker")} htmlFor="del-worker">
                <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                  <SelectTrigger id="del-worker"><SelectValue placeholder={tx("Elegí un trabajador", "Choose a worker")} /></SelectTrigger>
                  <SelectContent>
                    {employees.filter((emp) => emp.status !== "inactivo").map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>{emp.name}{emp.dni_cuil ? `, DNI ${emp.dni_cuil}` : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={tx("Elemento", "Item")} htmlFor="del-item">
                <Select value={selectedEppId} onValueChange={setSelectedEppId}>
                  <SelectTrigger id="del-item"><SelectValue placeholder={tx("Elegí un elemento", "Choose an item")} /></SelectTrigger>
                  <SelectContent>
                    {eppItems.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}, {tx(`${item.stock} disponibles`, `${item.stock} available`)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-landing-soft">{tx("Cantidad", "Quantity")}</span>
                <Stepper min={1} label={tx("Cantidad", "Quantity")} value={quantity} onChange={setQuantity} />
              </div>
              <Field label={tx("Observaciones", "Notes")} htmlFor="del-notes">
                <Input id="del-notes" placeholder={tx("Ej: reposición por desgaste", "E.g. replacement due to wear")} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <DialogFooter className="mt-auto">
                <Button type="button" variant="outline" onClick={() => setShowDeliveryDialog(false)}>{tx("Cancelar", "Cancel")}</Button>
                <Button type="submit" disabled={savingDelivery}>{savingDelivery ? tx("Registrando", "Saving") : tx("Registrar y firmar", "Save and sign")}</Button>
              </DialogFooter>
            </form>
          </DialogSplit>
        </DialogContent>
      </Dialog>

      <SignaturePad
        open={showSignatureDialog}
        onOpenChange={setShowSignatureDialog}
        employeeName={deliveryToSign ? employeeOf(deliveryToSign) : undefined}
        item={deliveryToSign ? itemOf(deliveryToSign) : undefined}
        quantity={deliveryToSign?.quantity}
        onSave={handleSaveSignature}
        onCancel={() => setShowSignatureDialog(false)}
      />
      <AffidavitModal
        open={showAffidavitDialog}
        employeeName={pendingDeliveryToSign ? employeeOf(pendingDeliveryToSign) : tx("Operario", "Worker")}
        onAccept={handleAffidavitAccepted}
        onCancel={() => setShowAffidavitDialog(false)}
      />
      <SignedReceipt delivery={signedDelivery} onClose={() => setSignedDelivery(null)} />

      <Dialog open={!!viewSignatureUrl} onOpenChange={(open) => !open && setViewSignatureUrl(null)}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{tx("Firma del trabajador", "Worker's signature")}</DialogTitle>
            <DialogDescription className="sr-only">{tx("Firma guardada con la entrega", "Signature stored with the delivery")}</DialogDescription>
          </DialogHeader>
          {viewSignatureUrl && <img src={viewSignatureUrl} alt={tx("Firma del trabajador", "Worker's signature")} className="w-full rounded-2xl bg-white p-4" />}
        </DialogContent>
      </Dialog>

      {companyId && (
        <NewTransferDialog
          open={isNewTransferOpen}
          onOpenChange={setIsNewTransferOpen}
          companyId={companyId}
          userId={user?.id}
          onTransferCreated={(created) => {
            refreshOperationalData();
            setSelectedTransfer(created);
            setIsDetailOpen(true);
          }}
        />
      )}
      <TransferDetailDialog transfer={selectedTransfer} open={isDetailOpen} onOpenChange={setIsDetailOpen} onRefresh={refreshOperationalData} />
    </AppLayout>
  );
}
