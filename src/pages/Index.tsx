import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Building2,
  Check,
  ChevronRight,
  ClipboardCheck,
  Container,
  FileSearch,
  FileText,
  FileCheck2,
  FileSpreadsheet,
  Factory,
  Fuel,
  HardHat,
  Menu,
  Mountain,
  PackageCheck,
  PenLine,
  QrCode,
  ShieldCheck,
  Signature,
  Sparkles,
  Timer,
  Truck,
  Users,
  Warehouse,
  Wheat,
  X,
} from "lucide-react";
import Footer from "@/components/Footer";
import AnimatedCounter from "@/components/AnimatedCounter";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";
import { openCalendly } from "@/utils/calendly";

const iproupUrl =
  "https://www.iproup.com/startups/71259-startup-saltena-digitaliza-entregas-de-elementos-de-seguridad-y-se-expande-por-el-mundo";

const sectionReveal = {
  initial: { opacity: 0, y: 36 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.65, ease: "easeOut" as const },
};

function ProductPreview({ language }: { language: "es" | "en" }) {
  const isEnglish = language === "en";

  return (
    <div className="product-screen relative mx-auto w-full max-w-2xl">
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#09130f] text-left shadow-2xl shadow-emerald-950/40">
        <div className="flex items-center justify-between border-b border-emerald-950/40 bg-[#0c1914] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="h-7 w-7 rounded-lg" />
            <span className="text-sm font-bold text-white">
              ifsin<span className="text-[#7cc7a1]">rem</span>
            </span>
            <span className="hidden rounded-md border border-emerald-500/20 px-2 py-1 text-[10px] text-emerald-300/70 sm:inline">
              {isEnglish ? "OPERATIONS" : "OPERACIONES"}
            </span>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2e7d4f] shadow-[0_0_6px_#7cc7a1]" />
            {isEnglish ? "Overview" : "Vista general"}
          </span>
        </div>

        <div className="grid min-h-[310px] sm:grid-cols-[150px_1fr]">
          <aside className="hidden border-r border-emerald-950/40 bg-[#07110d] p-4 sm:block">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {isEnglish ? "Workspace" : "Espacio de trabajo"}
            </p>
            <div className="space-y-1.5 text-xs">
              {[
                { icon: Warehouse, label: isEnglish ? "Locations" : "Ubicaciones", active: true },
                { icon: Boxes, label: isEnglish ? "Inventory" : "Inventario", active: false },
                { icon: Truck, label: isEnglish ? "Transfers" : "Transferencias", active: false },
                { icon: ClipboardCheck, label: isEnglish ? "Deliveries" : "Entregas", active: false },
              ].map(({ icon: ItemIcon, label, active }) => {
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${
                      active
                        ? "bg-[#1f5c46]/15 text-[#7cc7a1] border border-[#7cc7a1]/30 font-semibold"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <ItemIcon className="h-3.5 w-3.5" />
                    {label}
                  </div>
                );
              })}
            </div>
          </aside>

          <div className="p-4 sm:p-6 bg-[#09130f]">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">
                  {isEnglish ? "Operations" : "Operaciones"} /{" "}
                  {isEnglish ? "Overview" : "Resumen"}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-white">
                  {isEnglish ? "A clear view of your operation" : "Una operación a la vista"}
                </h2>
              </div>
              <span className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1.5 text-[10px] text-emerald-300">
                {isEnglish ? "All locations" : "Todas las sedes"}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  icon: Warehouse,
                  label: isEnglish ? "Stock by location" : "Stock por ubicación",
                  value: isEnglish ? "Centralized" : "Centralizado",
                },
                {
                  icon: Truck,
                  label: isEnglish ? "Transfers" : "Movimientos",
                  value: isEnglish ? "Traceable" : "Trazables",
                },
                {
                  icon: FileCheck2,
                  label: isEnglish ? "Deliveries" : "Entregas",
                  value: isEnglish ? "Documented" : "Documentadas",
                },
              ].map(({ icon: Icon, label, value }) => (
                <div
                  key={label}
                  className="rounded-xl border border-emerald-500/20 bg-[#0e1b15] p-3"
                >
                  <Icon className="mb-3 h-4 w-4 text-[#7cc7a1]" />
                  <p className="text-[10px] text-slate-400">{label}</p>
                  <p className="mt-1 text-xs font-semibold text-white">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-emerald-500/20 bg-[#0c1813] p-3.5 sm:p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-medium text-white">
                  {isEnglish ? "Operational flow" : "Circuito operativo"}
                </p>
                <span className="text-[10px] text-slate-500">
                  {isEnglish ? "Illustrative view" : "Vista ilustrativa"}
                </span>
              </div>
              <div className="space-y-2.5">
                {[
                  {
                    icon: PackageCheck,
                    title: isEnglish ? "Stock organized by location" : "Stock organizado por sede",
                    state: isEnglish ? "Inventory" : "Inventario",
                  },
                  {
                    icon: QrCode,
                    title: isEnglish ? "Dispatch with digital waybill" : "Despacho con remito digital",
                    state: isEnglish ? "In transit" : "En tránsito",
                  },
                  {
                    icon: Signature,
                    title: isEnglish ? "Delivery recorded for a worker" : "Entrega registrada por trabajador",
                    state: isEnglish ? "Documented" : "Documentada",
                  },
                ].map(({ icon: Icon, title, state }) => (
                  <div
                    key={title}
                    className="flex items-center gap-3 rounded-lg border border-emerald-500/15 bg-[#08120e] px-3 py-2.5"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#7cc7a1]" />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-slate-300">
                      {title}
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-950/60 border border-emerald-500/20 px-2 py-1 text-[9px] text-emerald-300">
                      {state}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="relative mt-3 text-center text-[11px] text-slate-500">
        {isEnglish
          ? "Illustrative interface · No customer or performance data shown"
          : "Interfaz ilustrativa · No representa datos de clientes ni métricas"}
      </p>
    </div>
  );
}

function OperationalFlowDemo({ language }: { language: "es" | "en" }) {
  const isEnglish = language === "en";
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { margin: "-100px" });
  const reduceMotion = useReducedMotion();
  const [activeStep, setActiveStep] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const steps = isEnglish
    ? [
        {
          icon: Boxes,
          label: "Inventory",
          title: "Stock by location",
          description: "See PPE catalog and stock organized by warehouse or worksite.",
        },
        {
          icon: Truck,
          label: "Dispatch",
          title: "Digital transfers",
          description: "Follow a dispatch from its origin to the receiving location.",
        },
        {
          icon: QrCode,
          label: "Receiving",
          title: "Mobile receiving",
          description: "Confirm the shipment at the worksite using its tracking code or QR.",
        },
        {
          icon: Signature,
          label: "Delivery",
          title: "Worker delivery records",
          description: "Keep each PPE delivery and its electronic signature together.",
        },
      ]
    : [
        {
          icon: Boxes,
          label: "Inventario",
          title: "Stock por ubicación",
          description: "Consultá el catálogo y el stock organizado por depósito u obra.",
        },
        {
          icon: Truck,
          label: "Despacho",
          title: "Transferencias digitales",
          description: "Seguí un despacho desde su origen hasta la sede que lo recibe.",
        },
        {
          icon: QrCode,
          label: "Recepción",
          title: "Recepción móvil",
          description: "Confirmá la carga en obra con el código de seguimiento o el QR.",
        },
        {
          icon: Signature,
          label: "Entrega",
          title: "Registro por trabajador",
          description: "Mantené cada entrega de EPP junto a su firma electrónica.",
        },
      ];

  useEffect(() => {
    if (!isInView || isPaused || reduceMotion) return;

    const timer = window.setInterval(() => {
      setActiveStep((current) => (current + 1) % steps.length);
    }, 5600);

    return () => window.clearInterval(timer);
  }, [isInView, isPaused, reduceMotion, steps.length]);

  const currentStep = steps[activeStep];
  const ScreenIcon = currentStep.icon;

  return (
    <motion.section
      {...sectionReveal}
      ref={sectionRef}
      id="demo-operativa"
      className="demo-stage-flow scroll-mt-20 border-y border-white/10 py-16 sm:py-24"
      onPointerEnter={() => setIsPaused(true)}
      onPointerLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] border border-white/10 bg-black/20 p-5 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-8 lg:p-12">
        <div className="mb-10 max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
            {isEnglish ? "A look inside the platform" : "Un recorrido por la plataforma"}
          </p>
          <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
            {isEnglish
              ? "From distributed stock to a documented delivery."
              : "Del stock distribuido a una entrega documentada."}
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-400">
            {isEnglish
              ? "Explore the main steps. This guided preview reflects real IfsinRem workflows and uses illustrative data."
              : "Recorré las etapas principales. Esta demo representa flujos reales de IfsinRem con datos ilustrativos."}
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:items-center">
          <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0" role="tablist" aria-label={isEnglish ? "Operational workflow" : "Flujo operativo"}>
            {steps.map(({ icon: Icon, label, title }, index) => (
              <button
                key={label}
                type="button"
                role="tab"
                id={`flow-tab-${index}`}
                aria-selected={activeStep === index}
                aria-controls="flow-screen"
                onClick={() => setActiveStep(index)}
                className={`flex h-[88px] w-[13rem] shrink-0 items-center rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7a1] lg:h-[88px] lg:w-full ${
                  activeStep === index
                    ? "border-[#7cc7a1]/40 bg-white shadow-lg shadow-black/20"
                    : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    activeStep === index
                      ? "bg-[#2e7d4f] text-white shadow-sm"
                      : "bg-white/10 text-slate-300"
                  }`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {index + 1}. {label}
                    </span>
                    <span className={`mt-1 line-clamp-2 block text-sm font-semibold ${activeStep === index ? "text-slate-900" : "text-slate-200"}`}>{title}</span>
                  </span>
                </span>
              </button>
            ))}
            <p className="hidden px-4 pt-1 text-xs text-slate-500 lg:block">
              {isEnglish ? "Select a step or let the preview advance." : "Elegí una etapa o dejá avanzar la demo."}
            </p>
          </div>

          <div className="product-screen overflow-hidden rounded-2xl border border-slate-200 bg-[#f2f5f3] shadow-2xl shadow-black/50 ring-1 ring-white/10">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#e3e8e6] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <img src="/logo.png" alt="" className="h-7 w-7 rounded-lg" />
                <span className="truncate text-sm font-bold text-slate-900">
                  ifsin<span className="text-[#1f5c46] font-extrabold">rem</span>
                </span>
                <span className="hidden border-l border-slate-300 pl-2.5 text-xs text-slate-500 sm:inline">
                  {isEnglish ? "Operations" : "Operaciones"}
                </span>
              </div>
              <span className="shrink-0 rounded-md border border-slate-300 bg-[#eef2f0] px-2 py-1 text-[10px] font-medium text-slate-600">
                {isEnglish ? "Product tour" : "Demo de producto"}
              </span>
            </div>

            <div className="grid min-h-[410px] sm:grid-cols-[150px_1fr]">
              <aside className="hidden border-r border-slate-200 bg-[#e3e8e6] p-4 sm:block">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {isEnglish ? "Workspace" : "Espacio de trabajo"}
                </p>
                <div className="space-y-1">
                  {steps.map(({ icon: Icon, label }, index) => (
                    <div
                      key={label}
                      className={`flex items-center gap-2 rounded-md px-2 py-2 text-[11px] ${
                        activeStep === index
                          ? "bg-emerald-500/10 font-medium text-emerald-700 border border-emerald-500/20"
                          : "text-slate-500"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </div>
                  ))}
                </div>
              </aside>

              <div className="min-w-0 p-4 sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">
                      {isEnglish ? "Operational management" : "Gestión operativa"} / {currentStep.label}
                    </p>
                    <h3 className="mt-1 truncate text-base font-semibold text-slate-950 sm:text-lg">
                      {currentStep.title}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded-full border border-slate-300 bg-[#dfe5e2] px-2.5 py-1 text-[10px] text-slate-600">
                    {isEnglish ? "Example data" : "Datos de ejemplo"}
                  </span>
                </div>

                <p className="mb-4 text-xs leading-5 text-slate-600 sm:text-sm">{currentStep.description}</p>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeStep}
                    id="flow-screen"
                    role="tabpanel"
                    aria-labelledby={`flow-tab-${activeStep}`}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                    className="min-h-[220px]"
                  >
                    {activeStep === 0 && (
                      <div className="overflow-hidden rounded-lg border border-slate-200">
                        <div className="flex items-center justify-between border-b border-slate-200 bg-[#dfe5e2] px-3 py-2.5">
                          <span className="text-xs font-semibold text-slate-800">
                            {isEnglish ? "Inventory by location" : "Inventario por ubicación"}
                          </span>
                          <Warehouse className="h-4 w-4 text-slate-500" />
                        </div>
                        <div className="grid grid-cols-[1.2fr_1fr_auto] gap-3 border-b border-slate-100 px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                          <span>{isEnglish ? "Item" : "Elemento"}</span>
                          <span>{isEnglish ? "Location" : "Ubicación"}</span>
                          <span>{isEnglish ? "Status" : "Estado"}</span>
                        </div>
                        {[
                          [isEnglish ? "Safety helmet" : "Casco de protección", isEnglish ? "Central warehouse" : "Depósito central"],
                          [isEnglish ? "Cut-resistant gloves" : "Guantes anticorte", isEnglish ? "Worksite" : "Obra"],
                        ].map(([item, location]) => (
                          <div key={item} className="grid grid-cols-[1.2fr_1fr_auto] items-center gap-3 border-b border-slate-100 px-3 py-3 last:border-0">
                            <span className="truncate text-xs font-medium text-slate-800">{item}</span>
                            <span className="truncate text-[11px] text-slate-600">{location}</span>
                            <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] text-emerald-800">
                              {isEnglish ? "Recorded" : "Registrado"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeStep === 1 && (
                      <div className="rounded-lg border border-slate-200 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[10px] uppercase tracking-wide text-slate-500">
                              {isEnglish ? "Digital waybill" : "Remito digital"}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">
                              {isEnglish ? "Warehouse transfer" : "Transferencia entre sedes"}
                            </p>
                          </div>
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] text-amber-800">
                            {isEnglish ? "In transit" : "En tránsito"}
                          </span>
                        </div>
                        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-md bg-[#dfe5e2] p-3">
                          <div>
                            <p className="text-[9px] uppercase text-slate-500">{isEnglish ? "Origin" : "Origen"}</p>
                            <p className="mt-1 text-xs font-medium text-slate-800">{isEnglish ? "Central warehouse" : "Depósito central"}</p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-slate-400" />
                          <div>
                            <p className="text-[9px] uppercase text-slate-500">{isEnglish ? "Destination" : "Destino"}</p>
                            <p className="mt-1 text-xs font-medium text-slate-800">{isEnglish ? "North worksite" : "Obra Norte"}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-600">
                          <QrCode className="h-4 w-4 text-slate-500" />
                          {isEnglish ? "Tracking code linked to the dispatch" : "Código QR asociado al despacho"}
                        </div>
                      </div>
                    )}

                    {activeStep === 2 && (
                      <div className="flex min-h-[190px] flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#f9faf9] p-5 text-center">
                        <span className="rounded-xl border border-slate-200 bg-[#eef2f0] p-3 text-slate-700">
                          <QrCode className="h-7 w-7" />
                        </span>
                        <p className="mt-3 text-sm font-semibold text-slate-900">
                          {isEnglish ? "Receive at the worksite" : "Recibir materiales en obra"}
                        </p>
                        <p className="mt-1 max-w-xs text-xs leading-5 text-slate-600">
                          {isEnglish
                            ? "Scan the dispatch QR or enter its tracking code to review and confirm the shipment."
                            : "Escaneá el QR del despacho o ingresá el código para revisar y confirmar la recepción."}
                        </p>
                        <span className="mt-4 inline-flex items-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-[11px] font-medium text-white">
                          <QrCode className="h-3.5 w-3.5" />
                          {isEnglish ? "Open QR scanner" : "Abrir escáner QR"}
                        </span>
                      </div>
                    )}

                    {activeStep === 3 && (
                      <div className="rounded-lg border border-slate-200 p-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <ClipboardCheck className="h-4 w-4 text-slate-600" />
                          <span className="text-xs font-semibold text-slate-900">
                            {isEnglish ? "PPE delivery record" : "Constancia de entrega de EPP"}
                          </span>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div className="rounded-md bg-[#dfe5e2] p-3">
                            <p className="text-[9px] uppercase tracking-wide text-slate-500">
                              {isEnglish ? "Worker" : "Trabajador"}
                            </p>
                            <p className="mt-1 text-xs font-medium text-slate-800">
                              {isEnglish ? "Demonstration worker" : "Trabajador de demostración"}
                            </p>
                          </div>
                          <div className="rounded-md bg-[#dfe5e2] p-3">
                            <p className="text-[9px] uppercase tracking-wide text-slate-500">
                              {isEnglish ? "Item delivered" : "Elemento entregado"}
                            </p>
                            <p className="mt-1 text-xs font-medium text-slate-800">
                              {isEnglish ? "Safety helmet" : "Casco de protección"}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between rounded-md border border-dashed border-slate-300 px-3 py-2.5">
                          <span className="flex items-center gap-2 text-[11px] text-slate-600">
                            <Signature className="h-4 w-4" />
                            {isEnglish ? "Electronic signature" : "Firma electrónica"}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {isEnglish ? "Recorded with delivery" : "Asociada a la entrega"}
                          </span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
                  {steps.map((step, index) => (
                    <span
                      key={step.label}
                      className={`h-1 rounded-full transition-all ${
                        activeStep === index ? "w-8 bg-[#2e7d4f]" : "w-3 bg-white/15"
                      }`}
                    />
                  ))}
                  <span className="ml-auto text-[10px] text-slate-500">
                    {activeStep + 1} / {steps.length}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>
    </motion.section>
  );
}

function EppAutofillDemo({ language }: { language: "es" | "en" }) {
  const isEnglish = language === "en";
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: false, margin: "-80px" });
  const reduceMotion = useReducedMotion();
  const [fieldIndex, setFieldIndex] = useState(0);
  const [characterIndex, setCharacterIndex] = useState(0);

  const fields = useMemo(
    () =>
      isEnglish
        ? [
            { label: "PPE name", value: "Industrial safety helmet", icon: HardHat },
            { label: "Category", value: "Head protection", icon: Boxes },
            { label: "Brand", value: "Delta Plus", icon: Building2 },
            { label: "Size", value: "Universal", icon: PackageCheck },
            { label: "Available stock", value: "24 units", icon: Warehouse },
            { label: "Minimum stock", value: "6 units", icon: ClipboardCheck },
          ]
        : [
            { label: "Nombre del EPP", value: "Casco de seguridad industrial", icon: HardHat },
            { label: "Categoría", value: "Protección craneal", icon: Boxes },
            { label: "Marca", value: "Delta Plus", icon: Building2 },
            { label: "Talle", value: "Universal", icon: PackageCheck },
            { label: "Stock disponible", value: "24 unidades", icon: Warehouse },
            { label: "Stock mínimo", value: "6 unidades", icon: ClipboardCheck },
          ],
    [isEnglish],
  );

  useEffect(() => {
    if (!isInView || reduceMotion) return;

    let timeout: number;
    if (fieldIndex >= fields.length) {
      timeout = window.setTimeout(() => {
        setFieldIndex(0);
        setCharacterIndex(0);
      }, 2400);
    } else if (characterIndex < fields[fieldIndex].value.length) {
      timeout = window.setTimeout(() => setCharacterIndex((index) => index + 1), 38);
    } else {
      timeout = window.setTimeout(() => {
        setFieldIndex((index) => index + 1);
        setCharacterIndex(0);
      }, 420);
    }

    return () => window.clearTimeout(timeout);
  }, [characterIndex, fieldIndex, fields, isInView, reduceMotion]);

  return (
    <motion.section
      {...sectionReveal}
      ref={sectionRef}
      id="demo-epp"
      className="demo-stage-epp scroll-mt-20 border-b border-white/10 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-[2rem] border border-white/10 bg-black/20 p-5 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-8 lg:p-12">
      <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="max-w-lg">
          <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
            {isEnglish ? "See a PPE record come together" : "Mirá cómo se completa una ficha de EPP"}
          </p>
          <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
            {isEnglish
              ? "Product information, organized as you enter it."
              : "Los datos del elemento, ordenados paso a paso."}
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-400">
            {isEnglish
              ? "This illustrative preview shows a PPE item being entered, from its name and category to stock levels."
              : "Esta vista ilustrativa muestra la carga de un EPP: nombre, categoría, marca y niveles de stock."}
          </p>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            {isEnglish
              ? "Example data only. The animation does not create or save a real product."
              : "Datos de ejemplo. La animación no crea ni guarda un producto real."}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#f2f5f3] shadow-2xl shadow-black/50 ring-1 ring-white/10">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#e3e8e6] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1f5c46]/15 text-[#1f5c46]">
                <PackageCheck className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {isEnglish ? "New PPE item" : "Nuevo elemento de EPP"}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isEnglish ? "Inventory · Example form" : "Inventario · Formulario de ejemplo"}
                </p>
              </div>
            </div>
            <span className="rounded-full border border-slate-200 bg-[#dfe5e2] px-2.5 py-1 text-[10px] font-medium text-slate-600">
              {isEnglish ? "Illustrative" : "Ilustrativo"}
            </span>
          </div>

          <div className="p-5 sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  {isEnglish ? "Item details" : "Datos del elemento"}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {isEnglish ? "Fields fill in automatically" : "Los campos se completan automáticamente"}
                </p>
              </div>
              <span className="text-[11px] font-medium tabular-nums text-slate-500">
                {Math.min(fieldIndex + (fieldIndex < fields.length && characterIndex > 0 ? 1 : 0), fields.length)} / {fields.length}
              </span>
            </div>

            <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <motion.div
                className="h-full rounded-full bg-[#1f5c46]"
                animate={{ width: reduceMotion ? "100%" : `${(fieldIndex / fields.length) * 100}%` }}
                transition={{ duration: reduceMotion ? 0 : 0.3 }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map(({ label, value, icon: Icon }, index) => {
                const fieldValue = reduceMotion
                  ? value
                  : index < fieldIndex
                    ? value
                    : index === fieldIndex
                      ? value.slice(0, characterIndex)
                      : "";
                const isFilled = fieldValue.length === value.length;

                return (
                  <motion.div
                    key={label}
                    initial={false}
                    animate={{ opacity: index <= fieldIndex || reduceMotion ? 1 : 0.58 }}
                    transition={{ duration: 0.2 }}
                    className={index === 0 ? "sm:col-span-2" : ""}
                  >
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-600">
                      {label}
                    </label>
                    <div className={`flex h-11 items-center gap-2.5 rounded-lg border px-3 transition-colors ${
                      isFilled
                        ? "border-[#b8c5b8] bg-[#f7f9f5]"
                        : "border-[#d9ddd6] bg-[#fafaf7]"
                    }`}>
                      <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                      <span className={`min-w-0 flex-1 truncate text-sm ${
                        fieldValue ? "font-medium text-slate-800" : "text-slate-400"
                      }`}>
                        {fieldValue || (isEnglish ? "Waiting for input…" : "Esperando carga…")}
                        {!reduceMotion && index === fieldIndex && fieldIndex < fields.length && (
                          <motion.span
                            aria-hidden="true"
                            animate={{ opacity: [1, 0, 1] }}
                            transition={{ duration: 0.8, repeat: Infinity }}
                            className="ml-px inline-block h-4 w-px translate-y-0.5 bg-emerald-800"
                          />
                        )}
                      </span>
                      {isFilled && <Check className="h-4 w-4 shrink-0 text-emerald-800" />}
                    </div>
                  </motion.div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-[#e5e7e1] pt-4">
              <span className="text-[11px] text-slate-500">
                {isEnglish ? "Stock unit: pieces" : "Unidad de stock: unidades"}
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg bg-[#304638] px-4 py-2.5 text-xs font-semibold text-white">
                <Check className="h-3.5 w-3.5" />
                {isEnglish ? "Save item" : "Guardar elemento"}
              </span>
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>
    </motion.section>
  );
}

function SignedDeliveryDemo({ language }: { language: "es" | "en" }) {
  const isEnglish = language === "en";
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: false, margin: "-80px" });
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState(0);

  const deliveredItems = isEnglish
    ? [
        { name: "Industrial safety helmet", detail: "Universal · Class B", quantity: "1" },
        { name: "Cut-resistant gloves", detail: "Size 9 · Pair", quantity: "1" },
        { name: "Protective glasses", detail: "Clear lens", quantity: "1" },
        { name: "Reflective vest", detail: "Size L", quantity: "1" },
      ]
    : [
        { name: "Casco de seguridad industrial", detail: "Universal · Clase B", quantity: "1" },
        { name: "Guantes anticorte", detail: "Talle 9 · Par", quantity: "1" },
        { name: "Antiparras de protección", detail: "Lente transparente", quantity: "1" },
        { name: "Chaleco reflectivo", detail: "Talle L", quantity: "1" },
      ];

  useEffect(() => {
    if (reduceMotion) {
      setPhase(5);
      return;
    }
    if (!isInView) return;

    const timer = window.setTimeout(
      () => setPhase((current) => (current >= 5 ? 0 : current + 1)),
      phase >= 5 ? 2800 : phase === 0 ? 700 : 950,
    );

    return () => window.clearTimeout(timer);
  }, [isInView, phase, reduceMotion]);

  const visibleItems = reduceMotion ? deliveredItems.length : Math.max(0, Math.min(phase - 1, deliveredItems.length));
  const signatureVisible = reduceMotion || phase >= 5;

  return (
    <motion.section
      {...sectionReveal}
      ref={sectionRef}
      id="demo-firma"
      className="demo-stage-sign scroll-mt-20 border-b border-white/10 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-[2rem] border border-white/10 bg-black/20 p-5 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-8 lg:p-12">
      <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="max-w-lg lg:order-2">
          <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
            {isEnglish ? "Delivery and signature, together" : "Entrega y firma, en una misma constancia"}
          </p>
          <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
            {isEnglish
              ? "Every item delivered appears on the signed record."
              : "Cada elemento entregado queda reflejado en el documento firmado."}
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-400">
            {isEnglish
              ? "Watch a sample delivery record fill with worker details and PPE items, then receive a simulated electronic signature."
              : "Mirá cómo se completa una constancia con los datos del trabajador y el detalle de EPP entregados, antes de incorporar una firma electrónica simulada."}
          </p>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            {isEnglish
              ? "Illustrative data and signature. This preview does not create a delivery or represent a legal certificate."
              : "Datos y firma ilustrativos. Esta vista no registra una entrega ni representa un certificado legal."}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#f2f5f3] shadow-2xl shadow-black/50 ring-1 ring-white/10 lg:order-1">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#e3e8e6] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1f5c46]/15 text-[#1f5c46]">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {isEnglish ? "PPE delivery record" : "Constancia de entrega de EPP"}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isEnglish ? "Delivery · Sample document" : "Entrega · Documento de ejemplo"}
                </p>
              </div>
            </div>
            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${
              signatureVisible
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                : "border-slate-200 bg-[#dfe5e2] text-slate-600"
            }`}>
              {signatureVisible
                ? isEnglish ? "Signed · Example" : "Firmada · Ejemplo"
                : isEnglish ? "In progress" : "En proceso"}
            </span>
          </div>

          <div className="p-5 sm:p-7">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {isEnglish ? "Delivered to" : "Entregado a"}
                </p>
                <motion.p
                  initial={false}
                  animate={{ opacity: phase >= 1 || reduceMotion ? 1 : 0.35 }}
                  className="mt-1 text-sm font-semibold text-slate-900"
                >
                  {phase >= 1 || reduceMotion
                    ? isEnglish ? "Lucía Fernández" : "Lucía Fernández"
                    : isEnglish ? "Completing recipient…" : "Completando destinatario…"}
                </motion.p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {phase >= 1 || reduceMotion
                    ? isEnglish ? "Employee · Worksite North" : "Trabajadora · Obra Norte"
                    : isEnglish ? "Employee details" : "Datos del trabajador"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {isEnglish ? "Date" : "Fecha"}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-800">
                  {isEnglish ? "02 Nov 2026" : "02 nov 2026"}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-[#e3e8e6] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:grid-cols-[minmax(0,1fr)_100px_58px]">
                <span>{isEnglish ? "PPE item" : "Elemento de EPP"}</span>
                <span className="hidden sm:block">{isEnglish ? "Details" : "Detalle"}</span>
                <span className="text-right">{isEnglish ? "Qty." : "Cant."}</span>
              </div>
              {deliveredItems.map((item, index) => {
                const isVisible = index < visibleItems;
                return (
                  <motion.div
                    key={item.name}
                    initial={false}
                    animate={{ opacity: isVisible ? 1 : 0.38, backgroundColor: isVisible ? "#ffffff" : "#f8faf9" }}
                    transition={{ duration: reduceMotion ? 0 : 0.35 }}
                    className="grid min-h-[54px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-slate-100 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_100px_58px]"
                  >
                    <span className={`text-xs ${isVisible ? "font-medium text-slate-800" : "text-slate-400"}`}>
                      {isVisible ? item.name : isEnglish ? "Awaiting item…" : "Esperando elemento…"}
                    </span>
                    <span className="hidden text-[10px] text-slate-500 sm:block">
                      {isVisible ? item.detail : "—"}
                    </span>
                    <span className="text-right text-xs font-medium tabular-nums text-slate-700">
                      {isVisible ? item.quantity : "—"}
                    </span>
                  </motion.div>
                );
              })}
              <div className="flex items-center justify-between border-t border-slate-200 bg-[#e3e8e6] px-3 py-2.5">
                <span className="text-[11px] font-semibold text-slate-700">
                  {isEnglish ? "Total items" : "Total de elementos"}
                </span>
                <span className="text-xs font-semibold tabular-nums text-slate-800">
                  {visibleItems} {isEnglish ? (visibleItems === 1 ? "item" : "items") : (visibleItems === 1 ? "elemento" : "elementos")}
                </span>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_1.1fr] sm:items-end">
              <p className="text-[11px] leading-5 text-slate-500">
                {isEnglish
                  ? "The recipient confirms receipt of the items listed above."
                  : "La persona receptora confirma la recepción de los elementos detallados arriba."}
              </p>
              <div className="rounded-lg border border-dashed border-slate-300 bg-[#dfe5e2] px-3 py-2">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-medium text-slate-600">
                    {isEnglish ? "Recipient signature" : "Firma del trabajador"}
                  </span>
                  {signatureVisible && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600">
                      <Check className="h-3 w-3" />
                      {isEnglish ? "Captured" : "Registrada"}
                    </span>
                  )}
                </div>
                <div className="flex h-12 items-center justify-center">
                  {signatureVisible ? (
                    <svg
                      viewBox="0 0 240 64"
                      role="img"
                      aria-label={isEnglish ? "Illustrative electronic signature" : "Firma electrónica ilustrativa"}
                      className="h-12 w-full max-w-[220px]"
                    >
                      <motion.path
                        d="M12 43 C24 42 27 19 34 21 C40 23 25 48 32 49 C38 50 48 28 54 30 C59 32 44 49 51 49 C60 50 69 27 76 29 C83 31 66 49 75 49 C83 49 90 40 95 39 C102 37 97 48 105 48 C116 49 122 35 129 36 C136 37 128 47 137 47 C147 47 155 32 161 33 C167 34 158 45 166 45 C175 45 183 36 190 35 C198 34 194 43 202 43 C211 43 216 36 228 33"
                        fill="none"
                        stroke="#1f5c46"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: reduceMotion ? 0 : 1.4, ease: "easeInOut" }}
                      />
                    </svg>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-[10px] text-slate-400">
                      <PenLine className="h-3.5 w-3.5" />
                      {isEnglish ? "Signature will appear after confirming items" : "La firma aparece al confirmar los elementos"}
                    </span>
                  )}
                </div>
                <p className="border-t border-slate-200 pt-1.5 text-center text-[9px] text-slate-500">
                  {signatureVisible
                    ? isEnglish ? "Lucía Fernández · illustrative signature" : "Lucía Fernández · firma ilustrativa"
                    : isEnglish ? "Signature area" : "Área de firma"}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-[10px] text-slate-500" aria-live="polite">
                {signatureVisible
                  ? isEnglish ? "Record complete · 4 PPE items listed" : "Constancia completa · 4 elementos detallados"
                  : isEnglish ? "Adding delivery details…" : "Agregando el detalle de entrega…"}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-semibold ${
                signatureVisible ? "bg-[#1f5c46] text-white shadow-sm" : "bg-slate-100 text-slate-500"
              }`}>
                {signatureVisible ? <Check className="h-3 w-3" /> : <PenLine className="h-3 w-3" />}
                {signatureVisible
                  ? isEnglish ? "Signed record" : "Constancia firmada"
                  : isEnglish ? "Preparing record" : "Preparando constancia"}
              </span>
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>
    </motion.section>
  );
}

export default function Index() {
  const { language, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isEnglish = language === "en";

  const navItems = [
    { href: "#problema", label: isEnglish ? "The challenge" : "El desafío" },
    { href: "#beneficios", label: isEnglish ? "Benefits" : "Beneficios" },
    { href: "#plataforma", label: isEnglish ? "Platform" : "La plataforma" },
    { href: "#demo-operativa", label: isEnglish ? "Product tour" : "Ver el producto" },
    { href: "#sectores", label: isEnglish ? "Industries" : "Sectores" },
    { href: "#faq", label: "FAQ" },
  ];

  const benefits = [
    {
      icon: Timer,
      title: isEnglish ? "Less administrative work" : "Menos trabajo administrativo",
      description: isEnglish
        ? "Create records from text, documents or voice and stop double-entering the same data."
        : "Creá registros a partir de texto, documentos o voz y evitá cargar dos veces la misma información.",
    },
    {
      icon: ShieldCheck,
      title: isEnglish ? "Real control over deliveries" : "Control real de las entregas",
      description: isEnglish
        ? "Every piece of PPE delivered is tied to a person, a date and a signed record."
        : "Cada EPP entregado queda asociado a una persona, una fecha y una constancia firmada.",
    },
    {
      icon: Warehouse,
      title: isEnglish ? "Inventory always visible" : "Inventario siempre a la vista",
      description: isEnglish
        ? "Stock by warehouse or worksite, minimum levels and movement history in one place."
        : "Stock por depósito u obra, niveles mínimos e historial de movimientos en un solo lugar.",
    },
    {
      icon: Users,
      title: isEnglish ? "Full history per worker" : "Historial completo por trabajador",
      description: isEnglish
        ? "See what each person received, when, and with which sizes or replacements."
        : "Consultá qué recibió cada persona, cuándo, y con qué talles o recambios.",
    },
    {
      icon: FileText,
      title: isEnglish ? "Documentation ready for audits" : "Documentación lista para auditar",
      description: isEnglish
        ? "Waybills, delivery records and files centralized and accessible when you need them."
        : "Remitos, constancias y archivos centralizados y accesibles cuando los necesitás.",
    },
    {
      icon: FileSearch,
      title: isEnglish ? "End-to-end traceability" : "Trazabilidad de punta a punta",
      description: isEnglish
        ? "Follow every movement and answer audits with concrete, connected information."
        : "Seguí cada movimiento y respondé auditorías con información concreta y conectada.",
    },
  ];

  const features = [
    {
      icon: Users,
      title: isEnglish ? "Workers" : "Trabajadores",
      description: isEnglish
        ? "Worker records, sizes, delivery history and replacements in one place."
        : "Legajos, talles, historial de entregas y recambios en un mismo lugar.",
      outcome: isEnglish ? "A complete record per person." : "Un legajo completo por persona.",
    },
    {
      icon: ClipboardCheck,
      title: isEnglish ? "Deliveries" : "Entregas de EPP",
      description: isEnglish
        ? "Delivery records with electronic signature, QR scanning and mobile receiving."
        : "Constancias de entrega con firma electrónica, escaneo QR y recepción móvil.",
      outcome: isEnglish ? "Every delivery documented." : "Cada entrega documentada.",
    },
    {
      icon: Warehouse,
      title: isEnglish ? "Inventory" : "Inventario y depósitos",
      description: isEnglish
        ? "Stock by location, minimum levels, movements and bulk imports from Excel."
        : "Stock por sede, niveles mínimos, movimientos e importación masiva desde Excel.",
      outcome: isEnglish ? "Stock always under control." : "Stock siempre bajo control.",
    },
    {
      icon: FileText,
      title: isEnglish ? "Documentation" : "Documentación",
      description: isEnglish
        ? "Digital waybills, delivery records and files connected to each operation."
        : "Remitos digitales, constancias y archivos conectados a cada operación.",
      outcome: isEnglish ? "Paperwork in one place." : "Papelera en un solo lugar.",
    },
    {
      icon: FileSearch,
      title: isEnglish ? "Audit and reports" : "Auditoría y reportes",
      description: isEnglish
        ? "Trace movements, consult records and review operational history when needed."
        : "Trazá movimientos, consultá registros y revisá el historial operativo cuando lo necesites.",
      outcome: isEnglish ? "Answers in minutes, not days." : "Respuestas en minutos, no en días.",
    },
  ];

  const implementationSteps = isEnglish
    ? [
        "Diagnostic and demo: we walk through the platform with your real workflow.",
        "Initial setup: we configure your company, sites, warehouses and PPE catalog, and import existing data.",
        "Data load and rollout: we load workers and stock, and train your team on day-to-day use.",
        "Supported operation: you run the platform daily with guidance during the initial rollout.",
      ]
    : [
        "Diagnóstico y demo: recorremos la plataforma junto a tu circuito real de trabajo.",
        "Configuración inicial: creamos tu empresa, sedes, depósitos y catálogo de EPP, e importamos los datos existentes.",
        "Carga y puesta en marcha: cargamos trabajadores y existencias, y capacitamos a tu equipo en el uso diario.",
        "Operación acompañada: usás la plataforma en el día a día con acompañamiento durante la implementación inicial.",
      ];

  const steps = isEnglish
    ? [
        "Organize workers, locations, warehouses and inventory.",
        "Register dispatches and transfers with digital waybills.",
        "Receive materials on site using QR codes and mobile devices.",
        "Record PPE deliveries and their corresponding documents.",
        "Consult stock, history and records from one place.",
      ]
    : [
        "Organizá trabajadores, sedes, depósitos y existencias.",
        "Registrá despachos y movimientos con remitos digitales.",
        "Recibí materiales en obra con códigos QR y dispositivos móviles.",
        "Documentá las entregas de EPP y sus constancias.",
        "Consultá stock, historial y registros desde un mismo lugar.",
      ];

  const capabilities = [
    {
      icon: Sparkles,
      title: isEnglish ? "AI-assisted records" : "Registros con asistencia de IA",
      description: isEnglish
        ? "Create operational records and obligations using text, documents or voice."
        : "Creá registros y obligaciones operativas a partir de texto, documentos o voz.",
    },
    {
      icon: QrCode,
      title: isEnglish ? "QR codes" : "Códigos QR",
      description: isEnglish
        ? "Identify dispatches and access related information with a scan."
        : "Identificá despachos y accedé a la información vinculada mediante un escaneo.",
    },
    {
      icon: FileCheck2,
      title: isEnglish ? "Electronic signature" : "Firma electrónica",
      description: isEnglish
        ? "Capture a signature on screen as part of the delivery record."
        : "Registrá una firma en pantalla como parte de la constancia de entrega.",
    },
    {
      icon: FileSpreadsheet,
      title: isEnglish ? "Excel import" : "Importación desde Excel",
      description: isEnglish
        ? "Bring existing worker or inventory data into the platform in bulk."
        : "Incorporá datos existentes de trabajadores o inventario de forma masiva.",
    },
  ];

  const sectors = [
    { icon: Mountain, name: isEnglish ? "Mining" : "Minería" },
    { icon: HardHat, name: isEnglish ? "Construction and worksites" : "Construcción y obras" },
    { icon: Fuel, name: isEnglish ? "Oil, gas and energy" : "Petróleo, gas y energía" },
    { icon: Wheat, name: isEnglish ? "Agriculture" : "Agricultura" },
    { icon: Container, name: isEnglish ? "Warehousing and logistics" : "Bodegas y logística" },
    { icon: Factory, name: isEnglish ? "Industry and manufacturing" : "Industria y manufactura" },
  ];

  return (
    <div className="landing-page min-h-screen overflow-x-hidden bg-[#04100b] text-slate-100">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#04100b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="IfsinRem, inicio">
            <img src="/logo.png" alt="" className="h-9 w-9 rounded-xl shadow-lg shadow-emerald-500/20 ring-1 ring-white/10" />
            <span className="text-xl font-bold tracking-tight text-white">
              ifsin<span className="text-[#7cc7a1] font-extrabold">rem</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex" aria-label={isEnglish ? "Main navigation" : "Navegación principal"}>
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-slate-300 transition-colors hover:text-[#7cc7a1]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSelector className="text-slate-300 hover:bg-white/10 hover:text-white" />
            <Link
              to="/auth"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
            >
              {t("header.login")}
            </Link>
            <button
              type="button"
              onClick={openCalendly}
              className="hidden items-center gap-2 rounded-xl bg-[#2e7d4f] hover:bg-[#3a9463] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#2e7d4f]/20 transition-all hover:scale-[1.02] sm:inline-flex"
            >
              {isEnglish ? "Request a demo" : "Solicitar una demo"}
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-slate-200 md:hidden"
              aria-label={mobileMenuOpen ? (isEnglish ? "Close menu" : "Cerrar menú") : (isEnglish ? "Open menu" : "Abrir menú")}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <nav
            id="mobile-navigation"
            className="border-t border-white/10 bg-[#04100b] px-4 py-4 md:hidden"
            aria-label={isEnglish ? "Mobile navigation" : "Navegación móvil"}
          >
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
              <Link
                to="/auth"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white"
              >
                {t("header.login")}
              </Link>
              <button
                type="button"
                onClick={openCalendly}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2e7d4f] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-[#2e7d4f]/20"
              >
                {isEnglish ? "Request a demo" : "Solicitar una demo"}
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section className="relative isolate overflow-hidden bg-[#05130d]">
          {/* Ambient green glows */}
          <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[#7cc7a1]/15 blur-[140px]" />
          <div className="pointer-events-none absolute top-32 -right-48 h-[460px] w-[460px] rounded-full bg-[#1f5c46]/20 blur-[130px]" />
          <div className="pointer-events-none absolute bottom-0 -left-48 h-[420px] w-[420px] rounded-full bg-[#7cc7a1]/10 blur-[120px]" />
          {/* Subtle grid texture */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(108,207,99,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(108,207,99,0.05) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
              maskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 30%, transparent 75%)",
              WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 30%, transparent 75%)",
            }}
          />

          <div className="relative mx-auto max-w-7xl px-4 pb-12 pt-16 text-center sm:px-6 sm:pt-24 lg:px-8">
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#7cc7a1]/30 bg-[#7cc7a1]/10 px-4 py-1.5 text-xs font-semibold text-[#7cc7a1]"
            >
              <span className="h-2 w-2 rounded-full bg-[#2e7d4f] shadow-[0_0_10px_#7cc7a1]" />
              {isEnglish
                ? "Operational management and traceability platform"
                : "Plataforma de gestión operativa y trazabilidad"}
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08 }}
              className="landing-heading mx-auto max-w-4xl text-5xl leading-[1.04] tracking-tight text-white sm:text-6xl lg:text-7xl"
            >
              {isEnglish ? (
                <>
                  Connect what happens in your operations{" "}
                  <span className="text-[#7cc7a1]">with reliable information.</span>
                </>
              ) : (
                <>
                  Conectá lo que pasa en tus operaciones{" "}
                  <span className="text-[#7cc7a1]">con información confiable.</span>
                </>
              )}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16 }}
              className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-300"
            >
              {isEnglish
                ? "From the warehouse to the worksite: record what was delivered, where it moved, who received it and what's still pending. IfsinRem keeps the physical operation and its information connected."
                : "Del depósito a la obra: registrá qué se entregó, dónde se movió, quién lo recibió y qué quedó pendiente. IfsinRem ayuda a que la operación física y su información estén siempre conectadas."}
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.24 }}
              className="mt-4 text-sm font-medium text-slate-400"
            >
              {isEnglish
                ? "For mining, construction, energy, agriculture, warehousing and industrial companies."
                : "Para minería, construcción, energía, agricultura, bodegas y empresas industriales."}
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
            >
              <button
                type="button"
                onClick={openCalendly}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#2e7d4f] hover:bg-[#3a9463] px-7 py-3 text-sm font-bold text-white shadow-xl shadow-[#2e7d4f]/25 transition-all hover:scale-[1.03]"
              >
                {isEnglish ? "Request a demo" : "Solicitar una demo"}
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#demo-operativa"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition-colors hover:border-[#7cc7a1]/50 hover:bg-[#7cc7a1]/10"
              >
                {isEnglish ? "See the product tour" : "Ver el recorrido del producto"}
                <ArrowDown className="h-4 w-4" />
              </a>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-400"
            >
              {[isEnglish ? "Stock by location" : "Stock por sede", isEnglish ? "QR dispatches" : "Despachos con QR", isEnglish ? "Worker delivery history" : "Historial por trabajador"].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#7cc7a1]" />
                  {item}
                </span>
              ))}
            </motion.div>

            {/* Stats band */}
            <dl className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-x-6 gap-y-8 border-t border-white/10 pt-10 sm:grid-cols-4">
              {[
                {
                  value: 1,
                  suffix: "",
                  label: isEnglish ? "platform for the whole PPE circuit" : "plataforma para todo el circuito de EPP",
                },
                {
                  value: 4,
                  suffix: "",
                  label: isEnglish ? "connected stages: stock, dispatch, receiving, delivery" : "etapas conectadas: stock, despacho, recepción y entrega",
                },
                {
                  value: 2,
                  suffix: "",
                  label: isEnglish ? "languages: Spanish and English" : "idiomas: español e inglés",
                },
                {
                  value: 5,
                  suffix: "",
                  label: isEnglish ? "connected modules: workers, EPP, inventory, transfers, reports" : "módulos conectados: trabajadores, EPP, inventario, transferencias y reportes",
                },
              ].map((stat) => (
                <div key={stat.label} className="text-center">
                  <dd className="landing-heading text-4xl text-white sm:text-5xl">
                    <AnimatedCounter value={stat.value} suffix={stat.suffix} />
                  </dd>
                  <dt className="mt-1.5 text-xs leading-5 text-slate-400">{stat.label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.5 }}
            >
              <ProductPreview language={language} />
            </motion.div>
          </div>
        </section>

        {/* Marquee strip */}
        <div className="relative overflow-hidden border-y border-white/10 bg-[#071a12] py-5">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-[#071a12] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-[#071a12] to-transparent" />
          <div className="flex w-max animate-marquee">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0 items-center gap-10 pr-10" aria-hidden={copy === 1}>
                {[
                  isEnglish ? "Construction" : "Construcción",
                  isEnglish ? "Mining" : "Minería",
                  isEnglish ? "Manufacturing" : "Industria",
                  isEnglish ? "Energy" : "Energía",
                  isEnglish ? "Industrial services" : "Servicios industriales",
                  "Stock por sede",
                  isEnglish ? "Digital waybills" : "Remitos digitales",
                  isEnglish ? "Electronic signature" : "Firma electrónica",
                  "QR",
                  "SRT 299/11",
                ].map((item) => (
                  <span key={item} className="flex items-center gap-10 whitespace-nowrap text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">
                    {item}
                    <Sparkles className="h-3.5 w-3.5 text-[#7cc7a1]/70" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <motion.section {...sectionReveal} id="problema" className="scroll-mt-20 border-y border-white/10 bg-[#071a12] py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:px-8">
            <div className="max-w-lg">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "The real challenge" : "El desafío real"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish
                  ? "Managing PPE with spreadsheets and paper has a hidden cost."
                  : "Gestionar EPP con planillas y papeles tiene un costo oculto."}
              </h2>
              <p className="mt-5 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "Every delivery, movement and signature ends up scattered across files, messages and paper. Coordinating the work and answering simple questions becomes slower every day."
                  : "Cada entrega, cada movimiento y cada firma quedan dispersos entre archivos, mensajes y papeles. Coordinar el trabajo y responder preguntas simples se vuelve más lento cada día."}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {(isEnglish
                ? [
                    "Not knowing how much stock is in each warehouse.",
                    "Losing sight of transfers between worksites.",
                    "Spending time searching for receipts and signatures.",
                    "Coordinating deliveries through WhatsApp and Excel.",
                    "Taking too long to find a worker's delivery history.",
                    "Keeping operational information in separate places.",
                  ]
                : [
                    "No saber cuánto stock hay en cada depósito.",
                    "Perder visibilidad de los movimientos entre obras.",
                    "Invertir tiempo en buscar constancias y firmas.",
                    "Coordinar entregas por WhatsApp y Excel.",
                    "Tardar en consultar el historial de un trabajador.",
                    "Tener información operativa en distintos lugares.",
                  ]
              ).map((item, i) => (
                <motion.div
                  key={item}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.45, delay: i * 0.06 }}
                  className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm"
                >
                  <span className="mt-0.5 h-fit rounded-full bg-[#7cc7a1]/15 p-1.5 text-[#7cc7a1]">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <p className="text-sm leading-6 text-slate-300">{item}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="beneficios" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "Concrete benefits" : "Beneficios concretos"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish ? "What your company gains." : "Lo que gana tu empresa."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "IfsinRem is not a form-filling tool. It organizes an important operational process so your team spends less time on paperwork and more time in control."
                  : "IfsinRem no es una herramienta para completar formularios. Organiza un proceso operativo importante para que tu equipo invierta menos tiempo en papeles y más tiempo en control."}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {benefits.map(({ icon: Icon, title, description }, i) => (
                <motion.article
                  key={title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.5, delay: i * 0.07 }}
                  className="group rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-sm transition-all hover:border-[#7cc7a1]/40 hover:bg-white/[0.07] hover:shadow-xl hover:shadow-[#2e7d4f]/5"
                >
                  <span className="inline-flex rounded-xl bg-[#7cc7a1]/15 p-3 text-[#7cc7a1] transition-colors group-hover:bg-[#7cc7a1]/25">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-white">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-400">{description}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="plataforma" className="scroll-mt-20 bg-[#071a12] py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-14 max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "One workspace for your operation" : "Un espacio de trabajo para tu operación"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish
                  ? "Every step of the PPE circuit, connected."
                  : "Cada etapa del circuito de EPP, conectada."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "Inventory, transfers and worker deliveries share the same information, so your team always knows what is where and who received what."
                  : "Inventario, transferencias y entregas a trabajadores comparten la misma información, para que tu equipo sepa siempre qué hay dónde y quién recibió qué."}
              </p>
            </div>
            <div className="border-y border-white/10">
              {[
                {
                  href: "#demo-epp",
                  title: isEnglish ? "Stock and inventory, always at hand" : "Stock e inventario, siempre a la vista",
                  description: isEnglish
                    ? "See PPE catalog and stock organized by warehouse or worksite, with minimum levels and movement history."
                    : "Consultá el catálogo de EPP y el stock organizado por depósito u obra, con niveles mínimos e historial de movimientos.",
                  link: isEnglish ? "See the inventory demo" : "Ver la demo de inventario",
                },
                {
                  href: "#demo-operativa",
                  title: isEnglish ? "Dispatches and receiving, paperless" : "Despachos y recepción, sin papeles",
                  description: isEnglish
                    ? "Coordinate transfers with digital waybills, track them with QR codes and confirm receipt from mobile devices."
                    : "Coordiná transferencias con remitos digitales, seguilas con códigos QR y registrá la recepción desde el celular.",
                  link: isEnglish ? "See the dispatch demo" : "Ver la demo de despachos",
                },
                {
                  href: "#demo-firma",
                  title: isEnglish ? "Deliveries documented with signature" : "Entregas documentadas con firma",
                  description: isEnglish
                    ? "Record each PPE delivery with sizes, replacements and an electronic signature, all in one delivery record."
                    : "Registrá cada entrega de EPP con talles, recambios y firma electrónica, todo dentro de la misma constancia.",
                  link: isEnglish ? "See the delivery demo" : "Ver la demo de entregas",
                },
              ].map(({ href, title, description, link }, i) => (
                <motion.a
                  key={href}
                  href={href}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.5, delay: i * 0.08 }}
                  className="group grid gap-4 border-b border-white/10 px-2 py-8 transition-colors last:border-b-0 hover:bg-white/5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-8 sm:px-6"
                >
                  <div className="max-w-2xl">
                    <h3 className="text-xl font-semibold tracking-tight text-white transition-colors group-hover:text-[#7cc7a1] sm:text-2xl">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">{description}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#7cc7a1]">
                    {link}
                    <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </motion.a>
              ))}
            </div>
          </div>
        </motion.section>

        <OperationalFlowDemo language={language} />
        <EppAutofillDemo language={language} />
        <SignedDeliveryDemo language={language} />

        <motion.section {...sectionReveal} id="funcionalidades" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "Grouped by what you need" : "Agrupadas por lo que necesitás"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish
                  ? "Everything your operation needs, in one platform."
                  : "Todo lo que tu operación necesita, en una plataforma."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "From worker records to audit-ready documentation, each area of the PPE circuit is covered."
                  : "Desde el legajo del trabajador hasta la documentación lista para auditoría, cada área del circuito de EPP está cubierta."}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, description, outcome }, i) => (
                <motion.article
                  key={title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.5, delay: i * 0.08 }}
                  className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-sm transition-all hover:border-[#7cc7a1]/40 hover:bg-white/[0.07] hover:shadow-xl hover:shadow-[#2e7d4f]/5"
                >
                  <span className="inline-flex w-fit rounded-xl bg-[#7cc7a1]/15 p-3 text-[#7cc7a1] transition-colors group-hover:bg-[#7cc7a1]/25">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-white">{title}</h3>
                  <p className="mt-3 flex-1 text-sm leading-6 text-slate-400">{description}</p>
                  <p className="mt-5 border-t border-white/10 pt-4 text-xs font-bold text-[#7cc7a1]">
                    {outcome}
                  </p>
                </motion.article>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="como-funciona" className="scroll-mt-20 border-y border-white/10 bg-[#071a12] py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-8">
            <div className="max-w-lg">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "A clear process" : "Un proceso claro"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish ? "From the warehouse to the worker." : "Del depósito al trabajador."}
              </h2>
              <p className="mt-5 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "Follow the flow your team already knows, with the information connected at each stage."
                  : "Seguí el circuito que tu equipo ya conoce, con la información conectada en cada etapa."}
              </p>
              <a href="#agendar-demo" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#7cc7a1] hover:text-[#3a9463]">
                {isEnglish ? "Talk through your workflow" : "Revisemos tu circuito operativo"}
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
            <ol className="space-y-3">
              {steps.map((step, index) => (
                <motion.li
                  key={step}
                  initial={{ opacity: 0, x: 24 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.45, delay: index * 0.06 }}
                  className="flex gap-4 rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm sm:items-center sm:p-5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2e7d4f] text-sm font-bold text-white shadow-lg shadow-[#2e7d4f]/20">
                    {index + 1}
                  </span>
                  <span className="text-sm leading-6 text-slate-200 sm:text-base">{step}</span>
                </motion.li>
              ))}
            </ol>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="tecnologia" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "Tools in service of the work" : "Herramientas al servicio del trabajo"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish ? "Technology for real operations." : "Tecnología aplicada a operaciones reales."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "Useful capabilities that help reduce manual steps and keep records close to the process."
                  : "Capacidades concretas para reducir pasos manuales y mantener los registros cerca del proceso."}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {capabilities.map(({ icon: Icon, title, description }, i) => (
                <motion.article
                  key={title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.5, delay: i * 0.07 }}
                  className="flex gap-4 rounded-xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm transition-all hover:border-[#7cc7a1]/40 hover:bg-white/[0.07]"
                >
                  <span className="h-fit rounded-lg bg-[#7cc7a1]/15 p-2.5 text-[#7cc7a1]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-semibold text-white">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
                  </div>
                </motion.article>
              ))}
            </div>
            <p className="mt-5 text-xs leading-5 text-slate-500">
              {isEnglish
                ? "The platform supports records related to Resolution SRT 299/11. This description does not make a claim about legal validity."
                : "La plataforma permite gestionar registros vinculados a la Resolución SRT 299/11. Esta descripción no implica una afirmación sobre su validez legal."}
            </p>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="sectores" className="scroll-mt-20 border-y border-white/10 bg-[#071a12] py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "Built for distributed work" : "Pensada para operaciones distribuidas"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish
                  ? "Wherever PPE moves between people and locations."
                  : "Donde el EPP se mueve entre personas y sedes."}
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sectors.map(({ icon: Icon, name }, i) => (
                <motion.div
                  key={name}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.45, delay: i * 0.07 }}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm transition-all hover:border-[#7cc7a1]/40 hover:bg-white/[0.07]"
                >
                  <Icon className="h-5 w-5 shrink-0 text-[#7cc7a1]" />
                  <span className="text-sm font-semibold text-slate-200">{name}</span>
                </motion.div>
              ))}
            </div>
            <p className="mt-5 text-sm leading-6 text-slate-400">
              {isEnglish
                ? "Different industries, similar operational challenges: distributed stock, field transfers and records that need to be easy to find."
                : "Distintos sectores, desafíos operativos compartidos: stock distribuido, movimientos en campo y registros que deben encontrarse fácilmente."}
            </p>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="implementacion" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-8">
            <div className="max-w-lg">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "From demo to operation" : "De la demo a la operación"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish
                  ? "You don't start from scratch. We set it up with you."
                  : "No arrancás de cero. Lo implementamos con vos."}
              </h2>
              <p className="mt-5 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "IfsinRem is not an outsourced service: your company runs its own operations on the platform. We accompany you through the initial implementation."
                  : "IfsinRem no es un servicio tercerizado: tu empresa gestiona sus propias operaciones en la plataforma. Te acompañamos durante la implementación inicial."}
              </p>
              <a href="#agendar-demo" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#7cc7a1] hover:text-[#3a9463]">
                {isEnglish ? "Start with a diagnostic" : "Empecemos con un diagnóstico"}
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
            <ol className="space-y-3">
              {implementationSteps.map((step, index) => (
                <motion.li
                  key={step}
                  initial={{ opacity: 0, x: 24 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.45, delay: index * 0.08 }}
                  className="flex gap-4 rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm sm:items-center sm:p-5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2e7d4f] text-sm font-bold text-white shadow-lg shadow-[#2e7d4f]/20">
                    {index + 1}
                  </span>
                  <span className="text-sm leading-6 text-slate-200 sm:text-base">{step}</span>
                </motion.li>
              ))}
            </ol>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="confianza" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-[#7cc7a1]">
                <ShieldCheck className="h-4 w-4" />
                {isEnglish ? "A practical approach" : "Una mirada operativa"}
              </div>
              <h2 className="landing-heading text-2xl tracking-tight text-white sm:text-3xl">
                {isEnglish
                  ? "Designed around how PPE is managed across a real operation."
                  : "Diseñada alrededor de cómo se gestiona el EPP en una operación real."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-400">
                {isEnglish
                  ? "IfsinRem brings day-to-day inventory and delivery workflows together, from the warehouse to the worksite."
                  : "IfsinRem conecta circuitos cotidianos de inventario y entrega, desde el depósito hasta el frente de trabajo."}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col lg:flex-row">
              <a
                href={iproupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 backdrop-blur transition-colors hover:border-[#7cc7a1]/50 hover:text-[#7cc7a1]"
              >
                {isEnglish ? "iProUP feature" : "Nota en iProUP"}
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <a
                href="https://infopymes.info/2026/11/ifsinrem-seguridad-laboral-pymes/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 backdrop-blur transition-colors hover:border-[#7cc7a1]/50 hover:text-[#7cc7a1]"
              >
                {isEnglish ? "InfoPymes article" : "Nota en InfoPymes"}
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={openCalendly}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2e7d4f] hover:bg-[#3a9463] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#2e7d4f]/25 transition-all hover:scale-[1.02]"
              >
                {isEnglish ? "Book a demo" : "Agendar demo"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="faq" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 text-center">
              <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
                {isEnglish ? "Frequently asked questions" : "Preguntas frecuentes"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-white sm:text-4xl">
                {isEnglish ? "Before you decide." : "Antes de decidir."}
              </h2>
            </div>
            <div className="space-y-3">
              {(isEnglish
                ? [
                    {
                      q: "How does implementation work?",
                      a: "We start with a diagnostic of your real workflow, then configure your company, sites, warehouses and PPE catalog, import your existing data and train your team. You run the platform from day one with support during the initial rollout.",
                    },
                    {
                      q: "Can I import the data I already have?",
                      a: "Yes. Workers and inventory can be imported in bulk from Excel, and the platform also accepts records created from text, documents or voice with AI assistance.",
                    },
                    {
                      q: "Does the signature have legal validity?",
                      a: "Deliveries capture an electronic signature together with evidence such as date, IP address, optional geolocation and a cryptographic integrity hash, all verifiable from a public link. The legal scope of an electronic record depends on the case and applicable regulations; we recommend validating it with your advisor.",
                    },
                    {
                      q: "Do I need a permanent internet connection?",
                      a: "The platform runs in the browser and reception is designed for mobile use in the field. For photo evidence and real-time sync we recommend a stable connection, but records are stored server-side as soon as the action is confirmed.",
                    },
                    {
                      q: "How do permissions work?",
                      a: "Each company defines roles — owner, admin, supervisor and field operator — with different levels of access to modules and actions, enforced at the database level, not just in the interface.",
                    },
                    {
                      q: "Can I export my information?",
                      a: "Yes. You can generate delivery records and operational reports in PDF, and the underlying data remains exportable. If you ever leave, your history is yours.",
                    },
                    {
                      q: "Who can see my company's data?",
                      a: "Data is isolated per company: each tenant only accesses its own workers, stock, transfers and documents. Public verification pages show only the minimum necessary information.",
                    },
                  ]
                : [
                    {
                      q: "¿Cómo es la implementación?",
                      a: "Empezamos con un diagnóstico de tu circuito real de trabajo, configuramos tu empresa, sedes, depósitos y catálogo de EPP, importamos tus datos existentes y capacitamos a tu equipo. Usás la plataforma desde el primer día con acompañamiento durante la implementación inicial.",
                    },
                    {
                      q: "¿Puedo importar los datos que ya tengo?",
                      a: "Sí. Trabajadores e inventario se pueden importar masivamente desde Excel, y la plataforma también permite crear registros a partir de texto, documentos o voz con asistencia de IA.",
                    },
                    {
                      q: "¿La firma tiene validez legal?",
                      a: "Las entregas registran una firma electrónica junto con evidencia como fecha, dirección IP, geolocalización opcional y un hash criptográfico de integridad, todo verificable desde un enlace público. El alcance jurídico de un registro electrónico depende del caso y la normativa aplicable; recomendamos validarlo con tu asesor.",
                    },
                    {
                      q: "¿Necesito conexión permanente a internet?",
                      a: "La plataforma funciona desde el navegador y la recepción está pensada para uso móvil en campo. Para evidencias fotográficas y sincronización en tiempo real recomendamos conexión estable, pero los registros quedan guardados en el servidor al confirmar cada acción.",
                    },
                    {
                      q: "¿Cómo funcionan los permisos?",
                      a: "Cada empresa define roles — titular, administrador, responsable y operario de campo — con distintos niveles de acceso a módulos y acciones, aplicados a nivel de base de datos y no solo en la interfaz.",
                    },
                    {
                      q: "¿Puedo exportar mi información?",
                      a: "Sí. Podés generar constancias de entrega y reportes operativos en PDF, y los datos subyacentes son exportables. Si algún día te vas, tu historial es tuyo.",
                    },
                    {
                      q: "¿Quién puede ver los datos de mi empresa?",
                      a: "Los datos están aislados por empresa: cada cliente solo accede a sus propios trabajadores, stock, transferencias y documentos. Las páginas públicas de verificación muestran únicamente la información mínima necesaria.",
                    },
                  ]
              ).map(({ q, a }, i) => (
                <details
                  key={q}
                  className="group rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-sm open:border-[#7cc7a1]/40 open:bg-white/[0.06] transition-colors"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-sm font-semibold text-white sm:text-base [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#7cc7a1] transition-transform group-open:rotate-90" />
                  </summary>
                  <p className="px-5 pb-5 text-sm leading-7 text-slate-400">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section {...sectionReveal} id="agendar-demo" className="scroll-mt-20 relative isolate overflow-hidden border-t border-white/10 bg-[#0a2417] py-20 sm:py-28">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[#7cc7a1]/15 blur-[130px]" />
          <div className="pointer-events-none absolute -bottom-24 right-0 h-[340px] w-[340px] rounded-full bg-[#1f5c46]/20 blur-[120px]" />
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                "linear-gradient(rgba(108,207,99,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(108,207,99,0.05) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
              maskImage: "radial-gradient(ellipse 70% 80% at 50% 50%, black 20%, transparent 75%)",
              WebkitMaskImage: "radial-gradient(ellipse 70% 80% at 50% 50%, black 20%, transparent 75%)",
            }}
          />

          <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <p className="text-sm font-bold uppercase tracking-wider text-[#7cc7a1]">
              {isEnglish ? "Ready to see it in action?" : "¿Listo para verlo en acción?"}
            </p>
            <h2 className="landing-heading mt-4 text-4xl tracking-tight text-white sm:text-5xl">
              {isEnglish
                ? "How much time does your team spend managing PPE manually?"
                : "¿Cuánto tiempo pierde hoy tu equipo gestionando EPP manualmente?"}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-300">
              {isEnglish
                ? "See how IfsinRem can help organize stock, document deliveries and trace your operation."
                : "Conocé cómo IfsinRem puede ayudarte a organizar el stock, documentar las entregas y dar trazabilidad a tu operación."}
            </p>
            <button
              type="button"
              onClick={openCalendly}
              className="mt-9 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#2e7d4f] hover:bg-[#3a9463] px-8 py-3.5 text-sm font-bold text-white shadow-xl shadow-[#2e7d4f]/25 transition-all hover:scale-[1.03]"
            >
              {isEnglish ? "Request a demo" : "Solicitar una demo"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.section>
      </main>

      <Footer />
    </div>
  );
}
