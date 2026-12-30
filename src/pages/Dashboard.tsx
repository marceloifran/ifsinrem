import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import AppLayout from "@/components/AppLayout";
import {
  Button as HeroButton,
  Card,
  CardBody,
  CardHeader,
  Chip,
} from "@heroui/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
  Users,
  Boxes,
  Truck,
  Building2,
  AlertTriangle,
  Plus,
  QrCode,
  FileSignature,
  CheckCircle2,
  TrendingUp,
  Eye,
  Loader2,
  Calendar,
  ArrowRight,
  MapPin,
  History,
  ShieldCheck,
  PackageCheck,
  SlidersHorizontal,
  ChevronRight,
  ExternalLink
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useQueryClient } from "@tanstack/react-query";
import { useEmployees, useEPPItems, useEPPDeliveries, eppKeys } from "@/hooks/useEPPData";
import {
  addEPPDelivery,
  signEPPDelivery,
  getSignatureUrl,
  checkWorkerHasSignedBefore,
  type Employee,
  type EPPItem,
  type EPPDelivery,
} from "@/services/eppService";
import { Transfer } from "@/types/inventory";
import {
  useOperationalLocations,
  useOperationalStock,
  useOperationalTransfers,
  useOperationalExceptions,
  useOperationalMovements,
  useInvalidateOperationalData,
} from "@/hooks/useOperationalData";
import { NewTransferDialog } from "@/components/transfers/NewTransferDialog";
import { TransferDetailDialog } from "@/components/transfers/TransferDetailDialog";
import { SignaturePad } from "@/components/SignaturePad";
import { AffidavitModal } from "@/components/AffidavitModal";
import { AIAssistantButton } from "@/components/ai/AIAssistantButton";

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, profile, isAdmin, signOut, isLoading: authLoading } = useAuth();
  const { t, language } = useLanguage();
  const companyId = profile?.company_id;

  // Typography scale: 12 steps (12px to 48px)
  const typeScale = {
    xs: "text-xs",      // 12px
    sm: "text-sm",      // 14px
    base: "text-base",  // 16px
    lg: "text-lg",      // 18px
    xl: "text-xl",      // 20px
    "2xl": "text-2xl",  // 24px
    "3xl": "text-3xl",  // 30px
    "4xl": "text-4xl",  // 36px
    "5xl": "text-5xl",  // 48px
  };

  // Glass effect classes
  const glass = "bg-white/5 backdrop-blur-md border border-white/10 shadow-sm";
  const glassStrong = "bg-white/10 backdrop-blur-lg border border-white/10 shadow-md";

  // React Query queries (EPP Module)
  const { data: employees = [], isLoading: loadingEmployees } = useEmployees(companyId);
  const { data: eppItems = [], isLoading: loadingItems } = useEPPItems(companyId);
  const { data: deliveries = [], isLoading: loadingDeliveries } = useEPPDeliveries(companyId);

  const { data: locations = [], isLoading: loadingLocations } = useOperationalLocations(companyId);
  const { data: locationStock = [], isLoading: loadingStock } = useOperationalStock(companyId);
  const { data: transfers = [], isLoading: loadingTransfers } = useOperationalTransfers(companyId);
  const { data: exceptions = [], isLoading: loadingExceptions } = useOperationalExceptions(companyId);
  const { data: movements = [], isLoading: loadingMovements } = useOperationalMovements(companyId, 6);
  const isLoadingOperational = loadingLocations || loadingStock || loadingTransfers || loadingExceptions || loadingMovements;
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
  const [savingDelivery, setSavingDelivery] = useState(false);

  // Signature preview
  const [viewSignatureUrl, setViewSignatureUrl] = useState<string | null>(null);
  const [loadingSigId, setLoadingSigId] = useState<string | null>(null);

  const queryClient = useQueryClient();

  const handleViewSignature = async (del: EPPDelivery) => {
    if (!del.signature_path) return;
    try {
      setLoadingSigId(del.id);
      const url = await getSignatureUrl(del.signature_path);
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
      toast.error("Selecciona un operario y un ítem de EPP.");
      return;
    }

    setSavingDelivery(true);
    try {
      await addEPPDelivery(companyId, {
        employee_id: selectedEmployeeId,
        epp_item_id: selectedEppId,
        delivery_date: new Date().toISOString().split("T")[0],
        quantity,
        supervisor_id: user?.id,
        notes: notes.trim() || undefined,
        status: "pendiente",
      });
      toast.success("Entrega de EPP registrada. Requiere firma del operario.");
      setShowDeliveryDialog(false);
      setSelectedEmployeeId("");
      setSelectedEppId("");
      setQuantity(1);
      setNotes("");
      await queryClient.invalidateQueries({ queryKey: eppKeys.all });
    } catch (err) {
      console.error("Error al registrar entrega EPP:", err);
      toast.error(err instanceof Error ? err.message : "Error al crear la entrega.");
    } finally {
      setSavingDelivery(false);
    }
  };

  const handleSignClick = async (del: EPPDelivery) => {
    const hasSignedBefore = await checkWorkerHasSignedBefore(del.employee_id);
    if (!hasSignedBefore) {
      setPendingDeliveryToSign(del);
      setShowAffidavitDialog(true);
    } else {
      setDeliveryToSign(del);
      setShowSignatureDialog(true);
    }
  };

  const handleAffidavitAccepted = () => {
    setShowAffidavitDialog(false);
    if (pendingDeliveryToSign) {
      setDeliveryToSign(pendingDeliveryToSign);
      setShowSignatureDialog(true);
      setPendingDeliveryToSign(null);
    }
  };

  const handleSaveSignature = async (signatureDataUrl: string) => {
    if (!deliveryToSign) return;
    try {
      await signEPPDelivery(deliveryToSign.id, signatureDataUrl);
      toast.success("Firma legal capturada y certificada con Hash SHA-256.");
      setShowSignatureDialog(false);
      setDeliveryToSign(null);
      await queryClient.invalidateQueries({ queryKey: eppKeys.all });
      refreshOperationalData();
    } catch (err) {
      console.error("Error al guardar firma:", err);
      toast.error("Error al procesar la firma.");
    }
  };

  // Operational KPIs Calculation
  const kpis = useMemo(() => {
    const inTransitTransfers = transfers.filter((t) => t.status === "en_transito" || t.status === "despachada");
    const activeLocationsCount = locations.length;
    const totalPhysicalUnits = locationStock.reduce((acc, s) => acc + (s.quantity || 0), 0) || eppItems.reduce((acc, i) => acc + (i.stock || 0), 0);
    const activeExceptionsCount = exceptions.length + transfers.filter((t) => t.status === "recibida_con_diferencias").length;

    // EPP Legal compliance
    const totalDeliveries = deliveries.length;
    const signedDeliveries = deliveries.filter((d) => d.status === "firmado").length;
    const pendingSignatures = deliveries.filter((d) => d.status === "pendiente").length;
    const complianceRate = totalDeliveries > 0 ? Math.round((signedDeliveries / totalDeliveries) * 100) : 100;

    return {
      activeLocationsCount,
      totalPhysicalUnits,
      inTransitTransfersCount: inTransitTransfers.length,
      inTransitList: inTransitTransfers,
      activeExceptionsCount,
      complianceRate,
      signedDeliveries,
      pendingSignatures,
      totalDeliveries,
    };
  }, [locations, locationStock, eppItems, transfers, exceptions, deliveries]);

  // Critical stock alerts (<= 5 units)
  const stockAlerts = useMemo(() => {
    return eppItems.filter((item) => item.stock <= 5);
  }, [eppItems]);

  // UX-01: consolidated actionable task list — pending signatures,
  // transfers awaiting reception, unresolved exceptions and critical stock.
  const pendingTasks = useMemo(() => {
    const tasks: Array<{
      id: string;
      icon: React.ReactNode;
      title: string;
      desc: string;
      actionLabel: string;
      onPress: () => void;
      tone: "warning" | "danger" | "primary";
    }> = [];

    transfers
      .filter((t) => t.status === "en_transito" || t.status === "despachada")
      .slice(0, 3)
      .forEach((trf) => {
        tasks.push({
          id: `trf-${trf.id}`,
          icon: <PackageCheck className="w-4 h-4" />,
          title: `${trf.tracking_code} · ${trf.destination_location_name}`,
          desc: `${trf.items?.length || 0} ítems en tránsito — confirmar recepción`,
          actionLabel: t('dash.receive'),
          onPress: () => navigate(`/recepcion/${trf.tracking_code}`),
          tone: "primary",
        });
      });

    deliveries
      .filter((d) => d.status === "pendiente")
      .slice(0, 3)
      .forEach((del) => {
        const emp = employees.find((e) => e.id === del.employee_id);
        const item = eppItems.find((i) => i.id === del.epp_item_id);
        tasks.push({
          id: `del-${del.id}`,
          icon: <FileSignature className="w-4 h-4" />,
          title: emp?.name || "Operario",
          desc: `Firma pendiente: ${del.quantity} u. de ${item?.name || "EPP"}`,
          actionLabel: t('dash.signOnSite'),
          onPress: () => handleSignClick(del),
          tone: "warning",
        });
      });

    if (exceptions.length > 0) {
      tasks.push({
        id: "exceptions",
        icon: <AlertTriangle className="w-4 h-4" />,
        title: `${exceptions.length} ${exceptions.length === 1 ? "excepción" : "excepciones"} sin resolver`,
        desc: t('dash.discrepancyDesc'),
        actionLabel: t('dash.reviewIssues'),
        onPress: () => navigate("/transferencias"),
        tone: "danger",
      });
    }

    if (stockAlerts.length > 0) {
      tasks.push({
        id: "stock",
        icon: <Boxes className="w-4 h-4" />,
        title: `${stockAlerts.length} ${stockAlerts.length === 1 ? "ítem con stock crítico" : "ítems con stock crítico"}`,
        desc: stockAlerts.slice(0, 3).map((i) => `${i.name} (${i.stock} u.)`).join(" · "),
        actionLabel: t('dash.manage'),
        onPress: () => navigate("/inventario"),
        tone: "warning",
      });
    }

    return tasks.slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transfers, deliveries, employees, eppItems, exceptions, stockAlerts, t, navigate]);

  return (
    <AppLayout>
      <div className="container max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={typeScale.xs + " text-slate-400 uppercase tracking-wider"}>
                {profile?.company_name || "Dashboard"}
              </span>
            </div>
            <h1 className={typeScale["3xl"] + " font-bold text-white tracking-tight"}>
              {t('dash.commandCenter')}
            </h1>
            <p className={typeScale.sm + " text-slate-400 mt-1"}>
              {t('dash.commandDesc')}
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <HeroButton
              onPress={() => setIsNewTransferOpen(true)}
              className={glass + " text-white hover:bg-white/10 font-semibold text-sm h-10 px-4 rounded-xl"}
              startContent={<Truck className="w-4 h-4" />}
            >
              {t('dash.newDispatch')}
            </HeroButton>
            <HeroButton
              onPress={() => navigate("/recepcion")}
              className={glass + " text-white hover:bg-white/10 font-semibold text-sm h-10 px-4 rounded-xl"}
              startContent={<QrCode className="w-4 h-4" />}
            >
              {t('dash.qrReception')}
            </HeroButton>
            <HeroButton
              onPress={() => setShowDeliveryDialog(true)}
              className={glass + " text-white hover:bg-white/10 font-semibold text-sm h-10 px-4 rounded-xl"}
              startContent={<FileSignature className="w-4 h-4 text-[#7cc7a1]" />}
            >
              {t('dash.deliverEPP299')}
            </HeroButton>
          </div>
        </div>

        {/* Priority Exceptions Alert (If Any) */}
        {kpis.activeExceptionsCount > 0 && (
          <Card className="border border-danger/40 bg-danger/5">
            <CardBody className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-danger/20 text-danger flex-shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-danger text-sm">
                    {kpis.activeExceptionsCount} {kpis.activeExceptionsCount === 1 ? t('dash.discrepancyDetected') : t('dash.discrepanciesDetected')}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('dash.discrepancyDesc')}
                  </p>
                </div>
              </div>
              <HeroButton
                size="sm"
                color="danger"
                onPress={() => navigate("/transferencias")}
                className="text-xs font-semibold rounded-xl"
              >
                {t('dash.reviewIssues')}
              </HeroButton>
            </CardBody>
          </Card>
        )}

        {/* Pending Tasks — actionable list (UX-01) */}
        {pendingTasks.length > 0 && (
          <Card className="border border-border shadow-sm">
            <CardHeader className="flex items-center justify-between pb-2 px-5 pt-5">
              <div>
                <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-warning" />
                  {t('dash.pendingTasks')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('dash.pendingTasksDesc')}
                </p>
              </div>
              <Chip size="sm" variant="flat" color="warning" className="font-bold">
                {pendingTasks.length}
              </Chip>
            </CardHeader>
            <CardBody className="px-5 pb-5 pt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {pendingTasks.map((task) => {
                  const toneStyles = {
                    danger: "border-danger/30 bg-danger/5",
                    warning: "border-warning/30 bg-warning/5",
                    primary: "border-success/30 bg-success/5",
                  }[task.tone];
                  const iconStyles = {
                    danger: "bg-danger/15 text-danger",
                    warning: "bg-warning/15 text-warning",
                    primary: "bg-success/15 text-success",
                  }[task.tone];
                  return (
                    <div
                      key={task.id}
                      className={`flex items-center gap-3 rounded-xl border p-3 ${toneStyles}`}
                    >
                      <div className={`p-2 rounded-lg shrink-0 ${iconStyles}`}>
                        {task.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{task.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{task.desc}</p>
                      </div>
                      <HeroButton
                        size="sm"
                        variant="flat"
                        onPress={task.onPress}
                        className="text-[11px] font-semibold h-8 px-3 shrink-0"
                      >
                        {task.actionLabel}
                      </HeroButton>
                    </div>
                  );
                })}
              </div>
            </CardBody>
          </Card>
        )}

        {/* 5 Operational KPIs Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* KPI 1: Sedes Físicas */}
          <Card isPressable onPress={() => navigate("/ubicaciones")} className="border border-border shadow-sm hover:border-success/50 transition-colors">
            <CardBody className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {t('dash.sitesAndWorks')}
                </span>
                <div className="p-2 rounded-xl bg-success/10 text-success">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {isLoadingOperational ? (
                  <Skeleton className="h-8 w-12 rounded-lg" />
                ) : (
                  <span className="text-2xl sm:text-3xl font-extrabold text-foreground">{kpis.activeLocationsCount}</span>
                )}
                <span className="text-xs text-muted-foreground">{t('dash.pointsInNetwork')}</span>
              </div>
              <div className="mt-2 text-[11px] text-success font-medium flex items-center gap-1">
                {t('dash.viewSiteNetwork')} <ChevronRight className="w-3 h-3" />
              </div>
            </CardBody>
          </Card>

          {/* KPI 2: Stock Distribuido */}
          <Card isPressable onPress={() => navigate("/inventario")} className="border border-border shadow-sm hover:border-success/50 transition-colors">
            <CardBody className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {t('dash.distributedStock')}
                </span>
                <div className="p-2 rounded-xl bg-success/10 text-success">
                  <Boxes className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {isLoadingOperational || loadingItems ? (
                  <Skeleton className="h-8 w-16 rounded-lg" />
                ) : (
                  <span className="text-2xl sm:text-3xl font-extrabold text-foreground">{kpis.totalPhysicalUnits}</span>
                )}
                <span className="text-xs text-muted-foreground">{t('dash.totalUnits')}</span>
              </div>
              <div className="mt-2 text-[11px] text-success font-medium flex items-center gap-1">
                {t('dash.viewInventoryBySite')} <ChevronRight className="w-3 h-3" />
              </div>
            </CardBody>
          </Card>

          {/* KPI 3: En Tránsito */}
          <Card isPressable onPress={() => navigate("/transferencias")} className="border border-border shadow-sm hover:border-success/50 transition-colors">
            <CardBody className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {t('dash.inTransit')}
                </span>
                <div className="p-2 rounded-xl bg-success/10 text-success">
                  <Truck className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {isLoadingOperational ? (
                  <Skeleton className="h-8 w-12 rounded-lg" />
                ) : (
                  <span className="text-2xl sm:text-3xl font-extrabold text-foreground">{kpis.inTransitTransfersCount}</span>
                )}
                <span className="text-xs text-muted-foreground">{t('dash.travelingOnRoute')}</span>
              </div>
              <div className="mt-2 text-[11px] text-success font-medium flex items-center gap-1">
                {t('dash.monitorDispatches')} <ChevronRight className="w-3 h-3" />
              </div>
            </CardBody>
          </Card>

          {/* KPI 4: Incidencias / Excepciones */}
          <Card
            isPressable
            onPress={() => navigate("/transferencias")}
            className={`border shadow-sm transition-colors ${
              kpis.activeExceptionsCount > 0 ? "border-danger/40 hover:border-danger" : "border-border hover:border-success/50"
            }`}
          >
            <CardBody className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {t('dash.discrepancies')}
                </span>
                <div className={`p-2 rounded-xl ${
                  kpis.activeExceptionsCount > 0 ? "bg-danger/10 text-danger" : "bg-success/10 text-success"
                }`}>
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {isLoadingOperational ? (
                  <Skeleton className="h-8 w-12 rounded-lg" />
                ) : (
                  <span className={`text-2xl sm:text-3xl font-extrabold ${kpis.activeExceptionsCount > 0 ? "text-danger" : "text-foreground"}`}>
                    {kpis.activeExceptionsCount}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">{t('dash.incidents')}</span>
              </div>
              <div className={`mt-2 text-[11px] font-medium flex items-center gap-1 ${
                kpis.activeExceptionsCount > 0 ? "text-danger" : "text-success"
              }`}>
                {kpis.activeExceptionsCount > 0 ? t('dash.attendExceptions') : t('dash.allConforming')} <ChevronRight className="w-3 h-3" />
              </div>
            </CardBody>
          </Card>

          {/* KPI 5: Cumplimiento Legal SRT 299 */}
          <Card isPressable onPress={() => navigate("/operarios")} className="border border-border shadow-sm hover:border-success/50 transition-colors">
            <CardBody className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {t('dash.legalSRT299')}
                </span>
                <div className="p-2 rounded-xl bg-success/10 text-success">
                  <FileSignature className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {loadingDeliveries ? (
                  <Skeleton className="h-8 w-16 rounded-lg" />
                ) : (
                  <span className="text-2xl sm:text-3xl font-extrabold text-success">{kpis.complianceRate}%</span>
                )}
                <span className="text-xs text-muted-foreground">{t('dash.signedLabel')}</span>
              </div>
              <div className="mt-2 text-[11px] text-muted-foreground font-medium flex items-center gap-1">
                <span>{kpis.pendingSignatures} {t('dash.pendingSigs')}</span> <ChevronRight className="w-3 h-3" />
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Clients Section with scroll animations */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.6 }}
          className="border border-white/10 bg-white/5 backdrop-blur-md rounded-2xl p-6"
        >
          <h3 className="text-lg font-bold text-white mb-4">Clientes</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { name: "BMI", label: "Bussiness Management International" },
              { name: "SACDE", label: "SACDE" },
              { name: "Munchteck", label: "Metalurgia" },
              { name: "Posco Arg", label: "Posco Argentina" },
            ].map((client, i) => (
              <motion.div
                key={client.name}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ delay: i * 0.1 }}
                className="border border-white/10 bg-white/5 rounded-xl p-4 flex flex-col items-center justify-center hover:bg-white/10 transition-colors"
              >
                <span className="text-white font-bold text-lg tracking-tight">{client.name}</span>
                <span className="text-slate-400 text-xs mt-1">{client.label}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Main Dashboard Layout: 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Left Column (2/3) */}
          <div className="lg:col-span-2 space-y-8">
            {/* 1. Active In-Transit Monitor */}
            <Card className="border border-border shadow-sm">
              <CardHeader className="flex items-center justify-between pb-2">
                <div>
                  <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                    <Truck className="w-5 h-5 text-success" />
                    {t('dash.dispatchesAndTransfers')}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t('dash.dispatchesDesc')}
                  </p>
                </div>

                <HeroButton
                  variant="light"
                  size="sm"
                  onPress={() => navigate("/transferencias")}
                  className="text-xs font-semibold text-success"
                >
                  {t('dash.viewAll')} <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </HeroButton>
              </CardHeader>
              <CardBody className="pt-0">
              {isLoadingOperational ? (
                <div className="space-y-3">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="bg-background border border-border rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="space-y-2 flex-1">
                        <Skeleton className="h-3.5 w-32" />
                        <Skeleton className="h-3 w-48" />
                        <Skeleton className="h-2.5 w-40" />
                      </div>
                      <Skeleton className="h-8 w-24 rounded-lg" />
                    </div>
                  ))}
                </div>
              ) : kpis.inTransitList.length === 0 ? (
                <div className="bg-background/40 border border-dashed border-border rounded-xl p-6 text-center">
                  <CheckCircle2 className="w-7 h-7 text-success mx-auto mb-2" />
                  <p className="text-sm font-semibold text-foreground">{t('dash.noInTransit')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t('dash.noInTransitDesc')}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {kpis.inTransitList.slice(0, 3).map((trf) => (
                    <div
                      key={trf.id}
                      className="bg-background border border-border rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-success/40 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-success">{trf.tracking_code}</span>
                          <Chip size="sm" variant="flat" color="success" className="h-5 text-[10px]">
                            {t('dash.inTransitBadge')}
                          </Chip>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-foreground font-medium">
                          <span>{trf.origin_location_name}</span>
                          <ArrowRight className="w-3 h-3 text-muted-foreground" />
                          <span className="text-success">{trf.destination_location_name}</span>
                        </div>
                        <span className="text-[11px] text-muted-foreground block">
                          {trf.items?.length || 0} ítems ({trf.total_units_dispatched || 0} unidades) {trf.transport_carrier ? `· ${trf.transport_carrier}` : ""}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedTransfer(trf);
                            setIsDetailOpen(true);
                          }}
                          className="text-xs h-8 px-2.5 border-border"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" /> QR
                        </Button>
                        <HeroButton
                          size="sm"
                          color="success"
                          onPress={() => navigate(`/recepcion/${trf.tracking_code}`)}
                          className="text-xs h-8 px-3 font-semibold flex-1 sm:flex-initial"
                        >
                          <QrCode className="w-3.5 h-3.5 mr-1" /> {t('dash.receive')}
                        </HeroButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              </CardBody>
            </Card>

            {/* 2. Recent EPP Deliveries (Preserved & Enhanced) */}
            <Card className="border border-border shadow-sm">
              <CardHeader className="flex items-center justify-between pb-2">
                <div>
                  <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                    <FileSignature className="w-5 h-5 text-success" />
                    {t('dash.eppDeliveriesSheet')}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t('dash.eppDeliveriesDesc')}
                  </p>
                </div>

                <HeroButton
                  variant="light"
                  size="sm"
                  onPress={() => navigate("/operarios")}
                  className="text-xs font-semibold text-success"
                >
                  {t('dash.viewWorkers')} <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </HeroButton>
              </CardHeader>
              <CardBody className="pt-0">
              {loadingDeliveries ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="bg-background border border-border rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="space-y-2 flex-1">
                        <Skeleton className="h-3.5 w-36" />
                        <Skeleton className="h-3 w-44" />
                        <Skeleton className="h-2.5 w-28" />
                      </div>
                      <Skeleton className="h-8 w-28 rounded-lg" />
                    </div>
                  ))}
                </div>
              ) : deliveries.length === 0 ? (
                <div className="bg-background/40 border border-dashed border-border rounded-xl p-6 text-center">
                  <FileSignature className="w-7 h-7 text-muted-foreground/40 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-foreground">{t('dash.noDeliveriesYet')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t('dash.noDeliveriesYetDesc')}</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {deliveries.slice(0, 4).map((del) => {
                    const emp = employees.find((e) => e.id === del.employee_id);
                    const item = eppItems.find((i) => i.id === del.epp_item_id);
                    const isSigned = del.status === "firmado";

                    return (
                      <div
                        key={del.id}
                        className="bg-background border border-border rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-success/30 transition-colors"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm text-foreground">{emp?.name || "Operario"}</span>
                            {emp?.dni_cuil && (
                              <span className="text-[11px] font-mono text-muted-foreground">
                                DNI: {emp.dni_cuil}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-foreground/80 mt-0.5">
                            {del.quantity} u. de <strong>{item?.name || "EPP"}</strong>
                          </p>
                          <span className="text-[10px] text-muted-foreground block mt-0.5">
                            {del.delivery_date} {del.notes ? `· "${del.notes}"` : ""}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                          {isSigned ? (
                            <Chip size="sm" variant="flat" color="success" startContent={<CheckCircle2 className="w-3.5 h-3.5" />} className="font-semibold">
                              {t('dash.signedBadge')}
                            </Chip>
                          ) : (
                            <HeroButton
                              size="sm"
                              color="success"
                              onPress={() => handleSignClick(del)}
                              className="h-8 text-xs font-semibold gap-1"
                            >
                              <FileSignature className="w-3.5 h-3.5" /> {t('dash.signOnSite')}
                            </HeroButton>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </CardBody>
            </Card>
          </div>

          {/* Right Column (1/3): Stock Alarms & Activity Feed */}
          <div className="space-y-6">
            {/* 1. Critical Stock Alert */}
            {(stockAlerts.length > 0 || loadingStock) && (
              <Card className="border border-warning/40 bg-warning/5 shadow-sm">
                <CardBody className="p-5 space-y-3">
                <div className="flex items-center gap-2 text-warning font-bold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  {t('dash.minStockAlert')}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('dash.minStockDesc')}
                </p>
                <div className="space-y-1.5">
                  {loadingStock ? (
                    [0, 1, 2].map((i) => (
                      <div key={i} className="bg-background/80 p-2.5 rounded-xl border border-border flex items-center justify-between">
                        <Skeleton className="h-3.5 w-32" />
                        <Skeleton className="h-3.5 w-10" />
                      </div>
                    ))
                  ) : (
                    stockAlerts.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="bg-background/80 p-2.5 rounded-xl border border-border flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-foreground truncate">{item.name}</span>
                      <span className="font-mono font-bold text-warning shrink-0 ml-2">
                        {item.stock} u.
                      </span>
                    </div>
                  ))
                  )}
                </div>
                </CardBody>
              </Card>
            )}

            {/* 2. Red de Sedes Físicas Resumen */}
            <Card className="border border-border shadow-sm">
              <CardHeader className="flex items-center justify-between pb-1 px-5 pt-5">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-success" />
                  {t('dash.siteNetwork')}
                </h4>
                <HeroButton
                  variant="light"
                  size="sm"
                  onPress={() => navigate("/ubicaciones")}
                  className="h-7 text-xs text-success font-semibold p-0"
                >
                  {t('dash.manage')}
                </HeroButton>
              </CardHeader>
              <CardBody className="px-5 pb-5">
              <div className="space-y-2">
                {isLoadingOperational ? (
                  [0, 1, 2, 3].map((i) => (
                    <div key={i} className="bg-background/80 p-2.5 rounded-xl border border-border flex items-center justify-between">
                      <div className="space-y-1.5">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-2.5 w-16" />
                      </div>
                      <Skeleton className="h-3.5 w-3.5 rounded" />
                    </div>
                  ))
                ) : (
                  locations.slice(0, 4).map((loc) => (
                  <div
                    key={loc.id}
                    onClick={() => navigate(`/inventario?location=${loc.id}`)}
                    className="bg-background/80 p-2.5 rounded-xl border border-border flex items-center justify-between text-xs hover:border-success/40 cursor-pointer transition-colors"
                  >
                    <div>
                      <span className="font-semibold text-foreground block">{loc.name}</span>
                      <span className="text-[10px] text-muted-foreground uppercase">{loc.type}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                ))
                )}
              </div>
              </CardBody>
            </Card>

            {/* 3. Live Operational Timeline */}
            <Card className="border border-border shadow-sm">
              <CardHeader className="flex items-center justify-between pb-1 px-5 pt-5">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                  <History className="w-4 h-4 text-success" />
                  {t('dash.recentActivity')}
                </h4>
                <HeroButton
                  variant="light"
                  size="sm"
                  onPress={() => navigate("/inventario")}
                  className="h-7 text-xs text-muted-foreground font-medium p-0"
                >
                  {t('dash.viewLog')}
                </HeroButton>
              </CardHeader>
              <CardBody className="px-5 pb-5">
              <div className="space-y-2.5">
                {loadingMovements ? (
                  [0, 1, 2, 3].map((i) => (
                    <div key={i} className="space-y-1.5 border-b border-border/50 pb-2 last:border-0">
                      <div className="flex items-center justify-between">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-2.5 w-14" />
                      </div>
                      <Skeleton className="h-2.5 w-40" />
                    </div>
                  ))
                ) : movements.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2 italic">{t('dash.noRecentMovements')}</p>
                ) : (
                  movements.slice(0, 4).map((m) => (
                    <div key={m.id} className="text-xs space-y-0.5 border-b border-border/50 pb-2 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-foreground text-[11px] uppercase">
                          {m.movement_type.replace(/_/g, " ")}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {new Date(m.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-muted-foreground text-[11px]">
                        <strong>{m.quantity} {m.unit}</strong> de {m.item_name}
                      </p>
                    </div>
                  ))
                )}
              </div>
              </CardBody>
            </Card>

            {/* AI Assistant Callout */}
            <Card className="border border-border bg-muted/50 shadow-sm">
              <CardBody className="p-4 space-y-2">
              <span className="text-xs font-bold text-success uppercase tracking-wider block">
                {t('dash.aiAssistant')}
              </span>
              <p className="text-xs text-muted-foreground">
                {t('dash.aiAssistantDesc')}
              </p>
              <AIAssistantButton />
              </CardBody>
            </Card>
          </div>
        </div>
      </div>

      {/* New EPP Delivery Dialog */}
      <Dialog open={showDeliveryDialog} onOpenChange={setShowDeliveryDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSignature className="w-5 h-5 text-emerald-400" />
              {t('dash.newEPPDelivery')}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t('dash.newEPPDeliveryDesc')}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateDelivery} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">{t('dash.receiverWorker')}</label>
              <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId} required>
                <SelectTrigger className="w-full h-11 bg-background border-border">
                  <SelectValue placeholder={t('dash.selectWorkerPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.name} (DNI: {emp.dni_cuil || "S/D"}) - {emp.job_title || "Operario"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">{t('dash.eppItem')}</label>
              <Select value={selectedEppId} onValueChange={setSelectedEppId} required>
                <SelectTrigger className="w-full h-11 bg-background border-border">
                  <SelectValue placeholder={t('dash.selectEPPPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {eppItems.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} ({item.stock} u. disponibles) {item.brand ? `· ${item.brand}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">{t('dashboard.quantity')}</label>
              <Input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                className="font-bold text-center"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">{t('dash.observationsLabel')}</label>
              <Input
                placeholder={t('dash.observationsPlaceholder')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setShowDeliveryDialog(false)}>
                {t('dash.cancel')}
              </Button>
              <Button type="submit" disabled={savingDelivery} className="bg-emerald-600 hover:bg-emerald-500 text-white">
                {savingDelivery ? t('dash.registering') : t('dash.registerDelivery')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Signature Pad Modal */}
      <SignaturePad
        open={showSignatureDialog}
        onOpenChange={setShowSignatureDialog}
        employeeName={employees.find((e) => e.id === deliveryToSign?.employee_id)?.name || "Operario"}
        onSave={handleSaveSignature}
      />

      {/* Affidavit First-Time Signing Modal */}
      <AffidavitModal
        open={showAffidavitDialog}
        onCancel={() => setShowAffidavitDialog(false)}
        employeeName={employees.find((e) => e.id === pendingDeliveryToSign?.employee_id)?.name || "Operario"}
        onAccept={handleAffidavitAccepted}
      />

      {/* New Transfer Modal */}
      <NewTransferDialog
        open={isNewTransferOpen}
        onOpenChange={setIsNewTransferOpen}
        companyId={companyId || ""}
        userId={user?.id}
        onTransferCreated={() => {
          refreshOperationalData();
        }}
      />

      {/* Transfer Detail & QR Modal */}
      <TransferDetailDialog
        transfer={selectedTransfer}
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        onRefresh={refreshOperationalData}
      />
    </AppLayout>
  );
}
