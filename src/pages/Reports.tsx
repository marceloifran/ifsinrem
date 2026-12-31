import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Blocks, EmptyState, LoadingRows, Page, PageHeader, Rise, Stage, useShortDate, useTx } from "@/components/app/kit";
import AppLayout from "@/components/AppLayout";
import { EASE_OUT } from "@/components/landing/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEmployees, useEPPDeliveries, useEPPItems } from "@/hooks/useEPPData";
import { cn } from "@/lib/utils";

type CategoryGroup = "head" | "hands" | "feet" | "body" | "eyes" | "hearing" | "breathing" | "other";

const groupOf = (category?: string | null): CategoryGroup => {
  const raw = (category || "").toLowerCase();
  if (raw.includes("cabeza") || raw.includes("crane")) return "head";
  if (raw.includes("mano")) return "hands";
  if (raw.includes("pie") || raw.includes("calza")) return "feet";
  if (raw.includes("cuerp") || raw.includes("corpora")) return "body";
  if (raw.includes("visu") || raw.includes("ocula") || raw.includes("ojo")) return "eyes";
  if (raw.includes("audi")) return "hearing";
  if (raw.includes("respi")) return "breathing";
  return "other";
};

const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-6 rounded-[20px] border border-landing-line bg-landing-card p-5 sm:p-7">
      <div className="flex flex-col gap-1">
        <h2 className="text-balance text-[22px] font-semibold leading-tight tracking-[-0.035em]">{title}</h2>
        <p className="text-[15px] text-landing-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {items.map(([color, label]) => (
        <span key={label} className="inline-flex items-center gap-2 text-sm text-landing-soft">
          <span aria-hidden="true" className={cn("h-3 w-3 rounded-[3px]", color)} />
          {label}
        </span>
      ))}
    </div>
  );
}

function BarRow({ label, value, max, warn }: { label: string; value: number; max: number; warn?: boolean }) {
  return (
    <li className="grid grid-cols-[minmax(84px,170px)_minmax(0,1fr)_44px] items-center gap-3.5 text-[15px]">
      <span className="break-words leading-tight">{label}</span>
      <motion.span
        aria-hidden="true"
        className={cn("h-[18px] origin-left rounded-r", warn ? "bg-landing-warn" : "bg-landing-ink")}
        style={{ width: `${max > 0 ? Math.max((value / max) * 100, value > 0 ? 1.5 : 0) : 0}%` }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.9, ease: EASE_OUT }}
      />
      <span className="text-right tabular-nums">{value}</span>
    </li>
  );
}

/* ── page ─────────────────────────────────────────────────────── */

const Reports = () => {
  const navigate = useNavigate();
  const tx = useTx();
  const shortDate = useShortDate();
  const { user, profile, isLoading: authLoading } = useAuth();
  const { language } = useLanguage();
  const companyId = profile?.company_id;

  const { data: employees = [], isLoading: loadingEmp } = useEmployees(companyId);
  const { data: eppItems = [], isLoading: loadingItems } = useEPPItems(companyId);
  const { data: deliveries = [], isLoading: loadingDel } = useEPPDeliveries(companyId);
  
  const loading = authLoading || !companyId || loadingEmp || loadingItems || loadingDel;
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [isExporting, setIsExporting] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [showAllStock, setShowAllStock] = useState(false);

  // Filter deliveries by EPP category if needed
  const filteredDeliveries = useMemo(() => {
    if (categoryFilter === "all") return deliveries;
    return deliveries.filter(d => groupOf(d.epp_item?.category) === categoryFilter);
  }, [deliveries, categoryFilter]);

  // Calculate high-level compliance metrics
  const metrics = useMemo(() => {
    const total = filteredDeliveries.reduce((sum, d) => sum + d.quantity, 0);
    const signed = filteredDeliveries.filter(d => d.status === "firmado").reduce((sum, d) => sum + d.quantity, 0);
    const pending = total - signed;
    // Si falta alguna firma, el redondeo no puede mostrar 100%.
    const complianceRate = total > 0 ? Math.min(Math.round((signed / total) * 100), pending > 0 ? 99 : 100) : 100;
    const pendingWorkers = new Set(filteredDeliveries.filter(d => d.status !== "firmado").map(d => d.employee_id)).size;
    
    // Count items in inventory below critical level (stock <= 5)
    const lowStockCount = eppItems.filter(item => item.stock <= 5).length;

    return { total, signed, pending, complianceRate, lowStockCount, pendingWorkers };
  }, [filteredDeliveries, eppItems]);

  const categoryData = useMemo(() => {
    const totals: Partial<Record<CategoryGroup, number>> = {};
    for (const d of filteredDeliveries) {
      const group = groupOf(d.epp_item?.category);
      totals[group] = (totals[group] || 0) + d.quantity;
    }
    return (Object.entries(totals) as [CategoryGroup, number][]).sort((a, b) => b[1] - a[1]);
  }, [filteredDeliveries]);

  // Últimos seis meses
  const trendData = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return {
        key: isoDay(date).slice(0, 7),
        short: date.toLocaleDateString(language === "en" ? "en-US" : "es-AR", { month: "short" }).replace(".", ""),
        long: date.toLocaleDateString(language === "en" ? "en-US" : "es-AR", { month: "long" }),
        signed: 0,
        pending: 0,
      };
    });
    for (const d of filteredDeliveries) {
      const month = months.find((m) => m.key === d.delivery_date?.slice(0, 7));
      if (month) month[d.status === "firmado" ? "signed" : "pending"] += d.quantity;
    }
    return months;
  }, [filteredDeliveries, language]);

  // Últimas 20 semanas, de lunes a domingo
  const activity = useMemo(() => {
    const perDay: Record<string, number> = {};
    for (const d of filteredDeliveries) if (d.delivery_date) perDay[d.delivery_date.slice(0, 10)] = (perDay[d.delivery_date.slice(0, 10)] || 0) + d.quantity;
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - 19 * 7);
    return Array.from({ length: 140 }, (_, i) => {
      // La grilla se llena por filas: una fila por día de la semana.
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (i % 20) * 7 + Math.floor(i / 20));
      const day = isoDay(date);
      return { day, units: perDay[day] || 0, future: date > today };
    });
  }, [filteredDeliveries]);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const doc = new jsPDF();
      const isEn = language === 'en';
      
      // Header Box
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.rect(10, 15, 190, 30);
      
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(isEn ? "PPE & WORK SAFETY CONTROL AUDIT REPORT" : "AUDITORÍA DE CONTROL DE EPP Y SEGURIDAD LABORAL", 15, 25);
      doc.setFontSize(9);
      doc.setFont("Helvetica", "normal");
      doc.text(`${isEn ? "Company" : "Empresa"}: ${profile?.company_name || "-"}`, 15, 33);
      doc.text(`${isEn ? "Generation Date" : "Fecha de Generación"}: ${new Date().toLocaleDateString(isEn ? "en-US" : "es-AR")}`, 15, 38);
      doc.text(`${isEn ? "Signature Rate" : "Tasa de Cumplimiento"}: ${metrics.complianceRate}%`, 130, 33);
      doc.text(`${isEn ? "Total PPE Delivered" : "Total EPP Entregados"}: ${metrics.total} u.`, 130, 38);

      // Employees Compliance Table
      doc.setFontSize(10);
      doc.setFont("Helvetica", "bold");
      doc.text(isEn ? "Worker Signature Summary:" : "Resumen de Firmas por Operario:", 10, 52);

      const tableRows = employees.map(emp => {
        const empDels = deliveries.filter(d => d.employee_id === emp.id);
        const totalEmp = empDels.reduce((sum, d) => sum + d.quantity, 0);
        const signedEmp = empDels.filter(d => d.status === "firmado").reduce((sum, d) => sum + d.quantity, 0);
        const pendingEmp = totalEmp - signedEmp;
        const rate = totalEmp > 0 ? `${Math.round((signedEmp / totalEmp) * 100)}%` : "N/A";
        return [emp.name, emp.dni_cuil, emp.job_title || (isEn ? "General" : "General"), totalEmp.toString(), signedEmp.toString(), pendingEmp.toString(), rate];
      });

      autoTable(doc, {
        startY: 55,
        head: isEn 
          ? [['Worker', 'ID / CUIL', 'Job Title', 'Delivered', 'Signed', 'Pending', 'Compliance Rate']]
          : [['Operario', 'DNI / CUIL', 'Puesto', 'Entregados', 'Firmados', 'Pendientes', 'Cumplimiento']],
        body: tableRows,
        theme: 'striped',
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [16, 19, 18], textColor: [255, 255, 255] }
      });

      // Stock alerts table
      const finalY = (doc as any).lastAutoTable.finalY + 12;
      doc.setFont("Helvetica", "bold");
      doc.text(isEn ? "Warehouse Critical Stock Status:" : "Estado Crítico de Stock en Depósito:", 10, finalY);

      const stockRows = eppItems.map(item => {
        const isCritical = item.stock <= 5 
          ? (isEn ? "YES (CRITICAL)" : "SÍ (CRÍTICO)") 
          : (isEn ? "NO (SUFFICIENT)" : "NO (SUFICIENTE)");
        return [item.name, item.brand || "-", item.type_model || "-", item.certified === "Si" ? (isEn ? "YES" : "SÍ") : "NO", `${item.stock} u.`, isCritical];
      });

      autoTable(doc, {
        startY: finalY + 3,
        head: isEn
          ? [['Item Name', 'Brand', 'Model', 'Certified', 'Current Stock', 'Stock Alert']]
          : [['Elemento', 'Marca', 'Modelo', 'Certificado', 'Stock Actual', 'Alerta']],
        body: stockRows,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [16, 19, 18], textColor: [255, 255, 255] }
      });

      const reportFileName = isEn ? `ppe_audit_report_${new Date().toISOString().split("T")[0]}.pdf` : `auditoria_epp_${new Date().toISOString().split("T")[0]}.pdf`;
      doc.save(reportFileName);
      toast.success(isEn ? "Consolidated audit report downloaded successfully" : "Reporte consolidado descargado con éxito");
    } catch (err: any) {
      toast.error(language === 'en' ? "Error generating PDF report" : "Error al generar reporte PDF");
    } finally {
      setIsExporting(false);
    }
  };


  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [authLoading, user, navigate]);
  if (!authLoading && !user) return null;

  const groupLabels: Record<CategoryGroup, string> = {
    head: tx("Cabeza", "Head"),
    hands: tx("Manos", "Hands"),
    feet: tx("Pies", "Feet"),
    body: tx("Corporal", "Body"),
    eyes: tx("Ocular", "Eyes"),
    hearing: tx("Auditiva", "Hearing"),
    breathing: tx("Respiratoria", "Breathing"),
    other: tx("Otros", "Other"),
  };
  const units = (count: number) => (count === 1 ? tx("1 unidad", "1 unit") : tx(`${count} unidades`, `${count} units`));
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  const monthTotals = trendData.map((month) => month.signed + month.pending);
  const monthMax = Math.max(1, ...monthTotals);
  const topMonths = trendData.filter((_, i) => monthTotals[i] === monthMax);
  const topCategory = categoryData.length > 1 && categoryData[0][1] > categoryData[1][1] ? categoryData[0][0] : null;
  const stockItems = eppItems
    .filter((item) => categoryFilter === "all" || groupOf(item.category) === categoryFilter)
    .sort((a, b) => a.stock - b.stock);
  const shownStock = showAllStock ? stockItems : stockItems.slice(0, 8);
  const stockMax = Math.max(1, ...stockItems.map((item) => item.stock));
  const critical = stockItems.filter((item) => item.stock <= 5);
  const activityMax = Math.max(1, ...activity.map((cell) => cell.units));
  const activityHalf = Math.ceil(activityMax / 2);
  const hovered = activity.find((cell) => cell.day === hoveredDay);

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={tx("Reportes", "Reports")}
          description={tx("Cuánto se entregó, cuánto está firmado y qué falta.", "How much was delivered, how much is signed and what is missing.")}
          actions={
            <>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger aria-label={tx("Categoría", "Category")} className="w-[220px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tx("Todas las categorías", "All categories")}</SelectItem>
                  {(Object.keys(groupLabels) as CategoryGroup[]).map((group) => (
                    <SelectItem key={group} value={group}>{groupLabels[group]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={handleExport} disabled={isExporting || loading}>
                <Download aria-hidden="true" />
                {isExporting ? tx("Generando...", "Generating...") : tx("Exportar auditoría", "Export audit")}
              </Button>
            </>
          }
        />

        {loading ? (
          <LoadingRows rows={6} />
        ) : metrics.total === 0 ? (
          <Rise delay={0.08}>
            <EmptyState
              title={categoryFilter === "all" ? tx("Todavía no hay entregas para medir", "No deliveries to measure yet") : tx("No hay entregas en esta categoría", "No deliveries in this category")}
              description={tx("Cuando registres la primera, acá vas a ver cuánto está firmado y qué falta.", "Once you record the first one, you will see how much is signed and what is missing.")}
              action={
                categoryFilter === "all"
                  ? <Button onClick={() => navigate("/operarios")}>{tx("Ir a operarios", "Go to workers")}</Button>
                  : <Button variant="outline" onClick={() => setCategoryFilter("all")}>{tx("Ver todas", "Show all")}</Button>
              }
            />
          </Rise>
        ) : (
          <>
            <Stage className="grid items-end gap-x-14 gap-y-7 lg:grid-cols-[auto_minmax(0,1fr)]">
              <p className="text-[clamp(104px,30vw,200px)] font-semibold leading-[.8] tracking-[-0.07em] tabular-nums lg:text-[clamp(130px,14vw,200px)]">{metrics.complianceRate}%</p>
              <div className="flex min-w-0 flex-col gap-4">
                <p className="text-balance text-[26px] font-semibold leading-tight tracking-[-0.035em]">
                  {metrics.pending === 0
                    ? tx(`Todo firmado: ${units(metrics.total)}.`, `Everything is signed: ${units(metrics.total)}.`)
                    : tx(
                        `${metrics.signed} de ${metrics.total} unidades entregadas tienen firma. ${metrics.pending === 1 ? "Falta 1" : `Faltan ${metrics.pending}`}, de ${metrics.pendingWorkers} ${metrics.pendingWorkers === 1 ? "trabajador" : "trabajadores"}.`,
                        `${metrics.signed} of ${metrics.total} delivered units are signed. ${metrics.pending} missing, from ${metrics.pendingWorkers} ${metrics.pendingWorkers === 1 ? "worker" : "workers"}.`,
                      )}
                </p>
                <Blocks total={metrics.total} on={metrics.signed} columns={23} max={92} tone="green" offTone="warn" className="h-5" />
                <Legend items={[["bg-landing-green", tx("Firmada", "Signed")], ["bg-landing-warn", tx("Sin firma", "Unsigned")]]} />
              </div>
            </Stage>

            <Rise delay={0.16} className="grid gap-6 lg:grid-cols-2">
              <Panel
                title={
                  topMonths.length === 1
                    ? tx(`${capital(topMonths[0].long)} fue el mes con más entregas`, `${topMonths[0].long} had the most deliveries`)
                    : tx("Entregas por mes", "Deliveries per month")
                }
                description={tx("Unidades por mes, últimos seis meses", "Units per month, last six months")}
              >
                <ul className="mt-auto flex h-[264px] items-end gap-3 sm:gap-4">
                  {trendData.map((month, i) => (
                    <li
                      key={month.key}
                      title={tx(`${capital(month.long)}: ${month.signed} firmadas, ${month.pending} sin firma`, `${month.long}: ${month.signed} signed, ${month.pending} unsigned`)}
                      className="flex min-w-0 flex-1 flex-col items-center gap-2.5"
                    >
                      <span className="text-[15px] font-semibold tabular-nums">
                        {monthTotals[i]}
                        <span className="sr-only">{tx(`: ${month.signed} firmadas, ${month.pending} sin firma`, `: ${month.signed} signed, ${month.pending} unsigned`)}</span>
                      </span>
                      <motion.span
                        aria-hidden="true"
                        className="flex w-full max-w-16 origin-bottom flex-col gap-0.5 overflow-hidden rounded-t"
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.8, ease: EASE_OUT, delay: i * 0.05 }}
                      >
                        {month.pending > 0 && <span className="bg-landing-warn" style={{ height: Math.max(3, (month.pending / monthMax) * 196) }} />}
                        <span className={monthTotals[i] ? "bg-landing-green" : "bg-landing-line"} style={{ height: monthTotals[i] ? (month.signed / monthMax) * 196 : 2 }} />
                      </motion.span>
                      <span className="text-sm text-landing-muted">{month.short}</span>
                    </li>
                  ))}
                </ul>
                <Legend items={[["bg-landing-green", tx("Firmadas", "Signed")], ["bg-landing-warn", tx("Sin firma", "Unsigned")]]} />
              </Panel>

              <Panel
                title={topCategory ? tx(`${groupLabels[topCategory]}, lo que más se entrega`, `${groupLabels[topCategory]} is delivered the most`) : tx("Entregas por categoría", "Deliveries by category")}
                description={tx("Unidades por tipo de protección", "Units by type of protection")}
              >
                <ul className="my-auto flex flex-col gap-5">
                  {categoryData.map(([group, value]) => <BarRow key={group} label={groupLabels[group]} value={value} max={categoryData[0][1]} />)}
                </ul>
              </Panel>

              <Panel
                title={tx("Entregas por día", "Deliveries per day")}
                description={
                  hovered
                    ? `${shortDate(hovered.day)}: ${hovered.units ? units(hovered.units) : tx("sin entregas", "no deliveries")}`
                    : tx("Últimas 20 semanas, de lunes a domingo", "Last 20 weeks, Monday to Sunday")
                }
              >
                <div
                  role="img"
                  aria-label={tx(`Entregas por día de las últimas 20 semanas. El día con más tuvo ${units(activityMax)}.`, `Deliveries per day over the last 20 weeks. The busiest day had ${units(activityMax)}.`)}
                  className="my-auto grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px] sm:gap-[5px]"
                  onPointerLeave={() => setHoveredDay(null)}
                >
                  {activity.map((cell) => (
                    <span
                      key={cell.day}
                      onPointerEnter={() => setHoveredDay(cell.future ? null : cell.day)}
                      className={cn("h-4 rounded sm:h-5", cell.future ? "" : cell.units === 0 ? "bg-landing-line" : cell.units <= activityHalf && activityMax > 1 ? "bg-landing-muted" : "bg-landing-ink")}
                    />
                  ))}
                </div>
                <Legend
                  items={
                    activityMax === 1
                      ? [["bg-landing-line", tx("Ninguna", "None")], ["bg-landing-ink", tx("1 unidad", "1 unit")]]
                      : [
                          ["bg-landing-line", tx("Ninguna", "None")],
                          ["bg-landing-muted", activityHalf === 1 ? tx("1 unidad", "1 unit") : tx(`Hasta ${activityHalf}`, `Up to ${activityHalf}`)],
                          ["bg-landing-ink", activityMax === activityHalf + 1 ? units(activityMax) : tx(`De ${activityHalf + 1} a ${activityMax}`, `${activityHalf + 1} to ${activityMax}`)],
                        ]
                  }
                />
              </Panel>

              <Panel
                title={
                  critical.length === 1
                    ? tx(`${critical[0].name} está en stock crítico`, `${critical[0].name} is critically low`)
                    : critical.length > 1
                      ? tx(`${critical.length} ítems en stock crítico`, `${critical.length} items critically low`)
                      : tx("Ningún ítem en stock crítico", "No items critically low")
                }
                description={tx("Unidades disponibles entre todas las sedes", "Units available across all sites")}
              >
                <ul className="my-auto flex flex-col gap-3.5">
                  {shownStock.map((item) => <BarRow key={item.id} label={item.name} value={item.stock} max={stockMax} warn={item.stock <= 5} />)}
                </ul>
                {stockItems.length > 8 && (
                  <Button size="sm" variant="outline" className="self-start" onClick={() => setShowAllStock((all) => !all)}>
                    {showAllStock ? tx("Ver menos", "Show fewer") : tx(`Ver los ${stockItems.length} ítems`, `Show all ${stockItems.length} items`)}
                  </Button>
                )}
              </Panel>
            </Rise>
          </>
        )}
      </Page>
    </AppLayout>
  );
};

export default Reports;
