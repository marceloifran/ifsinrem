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
  ClipboardCheck,
  FileText,
  FileCheck2,
  FileSpreadsheet,
  Factory,
  HardHat,
  History,
  Menu,
  PackageCheck,
  PenLine,
  QrCode,
  ShieldCheck,
  Signature,
  Sparkles,
  Truck,
  Warehouse,
  X,
  Zap,
} from "lucide-react";
import Footer from "@/components/Footer";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";
import { openCalendly } from "@/utils/calendly";

const iproupUrl =
  "https://www.iproup.com/startups/71259-startup-saltena-digitaliza-entregas-de-elementos-de-seguridad-y-se-expande-por-el-mundo";

function ProductPreview({ language }: { language: "es" | "en" }) {
  const isEnglish = language === "en";

  return (
    <div className="product-screen relative mx-auto w-full max-w-2xl">
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#09130f] text-left shadow-2xl shadow-emerald-950/40">
        <div className="flex items-center justify-between border-b border-emerald-950/40 bg-[#0c1914] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="h-7 w-7 rounded-lg" />
            <span className="text-sm font-bold text-white">
              ifsin<span className="text-[#6CCF63]">rem</span>
            </span>
            <span className="hidden rounded-md border border-emerald-500/20 px-2 py-1 text-[10px] text-emerald-300/70 sm:inline">
              {isEnglish ? "OPERATIONS" : "OPERACIONES"}
            </span>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#6CCF63] shadow-[0_0_6px_#6CCF63]" />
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
                        ? "bg-gradient-to-r from-[#059BAC]/20 to-[#6CCF63]/20 text-[#6CCF63] border border-[#6CCF63]/30 font-semibold"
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
                  <Icon className="mb-3 h-4 w-4 text-[#6CCF63]" />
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
                    <Icon className="h-4 w-4 shrink-0 text-[#6CCF63]" />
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
    <section
      ref={sectionRef}
      id="demo-operativa"
      className="scroll-mt-20 border-y border-slate-200/80 bg-[#f8faf9] py-16 sm:py-24"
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
        <div className="mb-10 max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
            {isEnglish ? "A look inside the platform" : "Un recorrido por la plataforma"}
          </p>
          <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
            {isEnglish
              ? "From distributed stock to a documented delivery."
              : "Del stock distribuido a una entrega documentada."}
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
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
                className={`flex h-[88px] w-[13rem] shrink-0 items-center rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:h-[88px] lg:w-full ${
                  activeStep === index
                    ? "border-emerald-500/40 bg-white shadow-md shadow-emerald-500/10"
                    : "border-transparent bg-transparent hover:border-slate-200 hover:bg-white/60"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    activeStep === index
                      ? "bg-gradient-to-br from-[#059BAC] to-[#6CCF63] text-white shadow-sm shadow-emerald-500/20"
                      : "bg-slate-100 text-slate-600"
                  }`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {index + 1}. {label}
                    </span>
                    <span className="mt-1 line-clamp-2 block text-sm font-semibold text-slate-900">{title}</span>
                  </span>
                </span>
              </button>
            ))}
            <p className="hidden px-4 pt-1 text-xs text-slate-500 lg:block">
              {isEnglish ? "Select a step or let the preview advance." : "Elegí una etapa o dejá avanzar la demo."}
            </p>
          </div>

          <div className="product-screen overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#f8faf9] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <img src="/logo.png" alt="" className="h-7 w-7 rounded-lg" />
                <span className="truncate text-sm font-bold text-slate-900">
                  ifsin<span className="text-[#059BAC] font-extrabold">rem</span>
                </span>
                <span className="hidden border-l border-slate-300 pl-2.5 text-xs text-slate-500 sm:inline">
                  {isEnglish ? "Operations" : "Operaciones"}
                </span>
              </div>
              <span className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-medium text-slate-600">
                {isEnglish ? "Product tour" : "Demo de producto"}
              </span>
            </div>

            <div className="grid min-h-[410px] sm:grid-cols-[150px_1fr]">
              <aside className="hidden border-r border-slate-200 bg-[#f8faf9] p-4 sm:block">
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
                  <span className="shrink-0 rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-[10px] text-slate-600">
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
                        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2.5">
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
                        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-md bg-slate-50 p-3">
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
                        <span className="rounded-xl border border-slate-200 bg-white p-3 text-slate-700">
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
                          <div className="rounded-md bg-slate-50 p-3">
                            <p className="text-[9px] uppercase tracking-wide text-slate-500">
                              {isEnglish ? "Worker" : "Trabajador"}
                            </p>
                            <p className="mt-1 text-xs font-medium text-slate-800">
                              {isEnglish ? "Demonstration worker" : "Trabajador de demostración"}
                            </p>
                          </div>
                          <div className="rounded-md bg-slate-50 p-3">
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
                        activeStep === index ? "w-8 bg-emerald-700" : "w-3 bg-slate-200"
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
    </section>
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
    <section
      ref={sectionRef}
      id="demo-epp"
      className="scroll-mt-20 border-b border-slate-200/80 bg-white py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
        <div className="max-w-lg">
          <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
            {isEnglish ? "See a PPE record come together" : "Mirá cómo se completa una ficha de EPP"}
          </p>
          <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
            {isEnglish
              ? "Product information, organized as you enter it."
              : "Los datos del elemento, ordenados paso a paso."}
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600">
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

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#f8faf9] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#059BAC]/15 to-[#6CCF63]/20 text-[#059BAC]">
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
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-600">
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
                className="h-full rounded-full bg-gradient-to-r from-[#059BAC] to-[#6CCF63]"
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
    </section>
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
    <section
      ref={sectionRef}
      id="demo-firma"
      className="scroll-mt-20 border-b border-slate-200/80 bg-[#f8faf9] py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
        <div className="max-w-lg lg:order-2">
          <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
            {isEnglish ? "Delivery and signature, together" : "Entrega y firma, en una misma constancia"}
          </p>
          <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
            {isEnglish
              ? "Every item delivered appears on the signed record."
              : "Cada elemento entregado queda reflejado en el documento firmado."}
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600">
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

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 lg:order-1">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#f8faf9] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#059BAC]/15 to-[#6CCF63]/20 text-[#059BAC]">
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
                : "border-slate-200 bg-slate-50 text-slate-600"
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
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-[#f8faf9] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:grid-cols-[minmax(0,1fr)_100px_58px]">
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
              <div className="flex items-center justify-between border-t border-slate-200 bg-[#f8faf9] px-3 py-2.5">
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
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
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
                        stroke="#059BAC"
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
                signatureVisible ? "bg-gradient-to-r from-[#059BAC] to-[#22c55e] text-white shadow-sm" : "bg-slate-100 text-slate-500"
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
    </section>
  );
}

export default function Index() {
  const { language, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isEnglish = language === "en";

  const navItems = [
    { href: "#problema", label: isEnglish ? "The challenge" : "El desafío" },
    { href: "#solucion", label: isEnglish ? "Platform" : "La plataforma" },
    { href: "#demo-operativa", label: isEnglish ? "Product tour" : "Ver el producto" },
    { href: "#como-funciona", label: isEnglish ? "How it works" : "Cómo funciona" },
    { href: "#sectores", label: isEnglish ? "Industries" : "Sectores" },
  ];

  const pillars = [
    {
      icon: Boxes,
      title: isEnglish ? "Stock and inventory" : "Stock e inventario",
      description: isEnglish
        ? "Know what is available in each location and keep track of inventory movements."
        : "Conocé las existencias en cada sede y seguí los movimientos entre depósitos y obras.",
      outcome: isEnglish
        ? "A shared view of distributed stock."
        : "Una misma vista del stock distribuido.",
    },
    {
      icon: Truck,
      title: isEnglish ? "Dispatch and receiving" : "Despachos y recepción",
      description: isEnglish
        ? "Coordinate transfers with digital waybills and confirm receipt from mobile devices."
        : "Coordiná transferencias con remitos digitales y registrá la recepción desde el celular.",
      outcome: isEnglish
        ? "Know what was sent and received."
        : "Sabé qué se envió y qué se recibió.",
    },
    {
      icon: ClipboardCheck,
      title: isEnglish ? "Worker deliveries" : "Entregas a trabajadores",
      description: isEnglish
        ? "Record PPE deliveries, sizes, replacements and electronic signatures."
        : "Registrá entregas de EPP, talles, recambios y firmas electrónicas.",
      outcome: isEnglish
        ? "A delivery history by worker."
        : "Un historial de entregas por persona.",
    },
    {
      icon: History,
      title: isEnglish ? "Traceability and records" : "Trazabilidad y registros",
      description: isEnglish
        ? "Find movements, delivery records and related documents when your team needs them."
        : "Consultá movimientos, constancias y documentación cuando tu equipo la necesita.",
      outcome: isEnglish
        ? "Information connected to the operation."
        : "Información conectada con la operación.",
    },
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
    { icon: HardHat, name: isEnglish ? "Construction and worksites" : "Construcción y obras" },
    { icon: Factory, name: isEnglish ? "Industry and manufacturing" : "Industria y manufactura" },
    { icon: Building2, name: isEnglish ? "Mining operations" : "Minería y yacimientos" },
    { icon: Zap, name: isEnglish ? "Energy and industrial services" : "Energía y servicios industriales" },
  ];

  return (
    <div className="landing-page min-h-screen overflow-x-hidden bg-white text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="IfsinRem, inicio">
            <img src="/logo.png" alt="" className="h-9 w-9 rounded-xl shadow-sm" />
            <span className="text-xl font-bold tracking-tight text-slate-950">
              ifsin<span className="bg-gradient-to-r from-[#059BAC] to-[#6CCF63] bg-clip-text text-transparent font-extrabold">rem</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex" aria-label={isEnglish ? "Main navigation" : "Navegación principal"}>
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-[#059BAC]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSelector />
            <Link
              to="/auth"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 sm:inline-flex"
            >
              {t("header.login")}
            </Link>
            <button
              type="button"
              onClick={openCalendly}
              className="hidden items-center gap-2 rounded-xl bg-gradient-to-r from-[#059BAC] to-[#22c55e] hover:from-[#048797] hover:to-[#16a34a] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/20 transition-all sm:inline-flex"
            >
              {isEnglish ? "Request a consultation" : "Solicitar diagnóstico"}
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden"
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
            className="border-t border-slate-200 bg-white px-4 py-4 md:hidden"
            aria-label={isEnglish ? "Mobile navigation" : "Navegación móvil"}
          >
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {item.label}
                </a>
              ))}
              <Link
                to="/auth"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {t("header.login")}
              </Link>
              <button
                type="button"
                onClick={openCalendly}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#059BAC] to-[#22c55e] px-4 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-500/20"
              >
                {isEnglish ? "Request an operational review" : "Solicitar diagnóstico operativo"}
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section className="relative isolate overflow-hidden bg-[#07110d] text-white">
          {/* Ambient teal & leaf green gradients matching logo */}
          <div className="pointer-events-none absolute -top-40 -left-40 h-[500px] w-[500px] rounded-full bg-[#059BAC]/20 blur-[130px]" />
          <div className="pointer-events-none absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-[#6CCF63]/15 blur-[130px]" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10 lg:px-8 lg:py-24">
            <div className="max-w-xl">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#6CCF63]/30 bg-[#6CCF63]/10 px-3.5 py-1.5 text-xs font-semibold text-[#6CCF63]">
                <span className="h-2 w-2 rounded-full bg-[#6CCF63] shadow-[0_0_8px_#6CCF63]" />
                {isEnglish
                  ? "Operational management and PPE traceability"
                  : "Gestión operativa y trazabilidad de EPP"}
              </p>
              <h1 className="text-4xl leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                {isEnglish ? (
                  <>
                    Your PPE operation,{" "}
                    <span className="bg-gradient-to-r from-[#059BAC] via-[#22c55e] to-[#6CCF63] bg-clip-text text-transparent">organized end to end.</span>
                  </>
                ) : (
                  <>
                    Tu operación de EPP,{" "}
                    <span className="bg-gradient-to-r from-[#059BAC] via-[#22c55e] to-[#6CCF63] bg-clip-text text-transparent">organizada de punta a punta.</span>
                  </>
                )}
              </h1>
              <p className="mt-6 max-w-lg text-base leading-7 text-slate-300 sm:text-lg">
                {isEnglish
                  ? "Bring stock, deliveries, transfers between locations and documentation together. Know what each warehouse holds, what each worker receives and where every record is."
                  : "Centralizá stock, entregas, movimientos entre sedes y documentación. Sabé qué tiene cada depósito, qué recibe cada trabajador y dónde encontrar cada registro."}
              </p>
              <p className="mt-4 text-sm font-medium text-slate-400">
                {isEnglish
                  ? "For industrial companies, construction teams and distributed operations."
                  : "Para empresas industriales, constructoras y operaciones con varias sedes."}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={openCalendly}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#059BAC] to-[#22c55e] hover:from-[#048797] hover:to-[#16a34a] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.02]"
                >
                  {isEnglish ? "Request an operational review" : "Solicitar diagnóstico operativo"}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#demo-operativa"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-emerald-400/50 hover:bg-emerald-500/10"
                >
                  {isEnglish ? "See how it works" : "Ver cómo funciona"}
                  <ArrowDown className="h-4 w-4" />
                </a>
              </div>
              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
                {[isEnglish ? "Stock by location" : "Stock por sede", isEnglish ? "QR dispatches" : "Despachos con QR", isEnglish ? "Worker delivery history" : "Historial por trabajador"].map((item) => (
                  <span key={item} className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-[#6CCF63]" />
                    {item}
                  </span>
                ))}
              </div>
            </div>
            <ProductPreview language={language} />
          </div>
        </section>

        <OperationalFlowDemo language={language} />
        <EppAutofillDemo language={language} />
        <SignedDeliveryDemo language={language} />

        <section id="problema" className="scroll-mt-20 border-y border-slate-200/80 bg-slate-50 py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:px-8">
            <div className="max-w-lg">
              <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
                {isEnglish ? "When operations grow" : "Cuando la operación crece"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
                {isEnglish
                  ? "Spreadsheets stop being enough."
                  : "Las planillas dejan de alcanzar."}
              </h2>
              <p className="mt-5 text-base leading-7 text-slate-600">
                {isEnglish
                  ? "When information is spread across files, messages and paper records, it becomes harder to coordinate the work and answer simple questions."
                  : "Cuando la información queda repartida entre archivos, mensajes y papeles, coordinar el trabajo y responder preguntas simples se vuelve más difícil."}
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
              ).map((item) => (
                <div key={item} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="mt-0.5 h-fit rounded-full bg-emerald-500/10 p-1.5 text-[#059BAC]">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <p className="text-sm leading-6 text-slate-700">{item}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="solucion" className="scroll-mt-20 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
                {isEnglish ? "One connected operation" : "Una operación conectada"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
                {isEnglish
                  ? "The entire PPE workflow, connected."
                  : "Todo el circuito operativo de EPP, conectado."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-600">
                {isEnglish
                  ? "Connect inventory, movements, worker deliveries and supporting records in one place."
                  : "Conectá inventario, movimientos, entregas a trabajadores y sus registros en un mismo lugar."}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {pillars.map(({ icon: Icon, title, description, outcome }) => (
                <article key={title} className="rounded-2xl border border-slate-200 bg-[#f8faf9] p-6 shadow-sm transition-all hover:shadow-md hover:border-emerald-500/30">
                  <span className="inline-flex rounded-xl bg-gradient-to-br from-[#059BAC]/15 to-[#6CCF63]/20 p-3 text-[#059BAC]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-slate-950">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
                  <p className="mt-5 border-t border-slate-200/60 pt-4 text-xs font-bold text-emerald-600">
                    {outcome}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="como-funciona" className="scroll-mt-20 border-y border-slate-200/80 bg-slate-50 py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-8">
            <div className="max-w-lg">
              <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
                {isEnglish ? "A clear process" : "Un proceso claro"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
                {isEnglish ? "From the warehouse to the worker." : "Del depósito al trabajador."}
              </h2>
              <p className="mt-5 text-base leading-7 text-slate-600">
                {isEnglish
                  ? "Follow the flow your team already knows, with the information connected at each stage."
                  : "Seguí el circuito que tu equipo ya conoce, con la información conectada en cada etapa."}
              </p>
              <a href="#agendar-demo" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#059BAC] hover:text-emerald-700">
                {isEnglish ? "Talk through your workflow" : "Revisemos tu circuito operativo"}
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
            <ol className="space-y-3">
              {steps.map((step, index) => (
                <li key={step} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:items-center sm:p-5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#059BAC] to-[#6CCF63] text-sm font-bold text-white shadow-sm shadow-emerald-500/20">
                    {index + 1}
                  </span>
                  <span className="text-sm leading-6 text-slate-700 sm:text-base">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="tecnologia" className="scroll-mt-20 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
                {isEnglish ? "Tools in service of the work" : "Herramientas al servicio del trabajo"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
                {isEnglish ? "Technology for real operations." : "Tecnología aplicada a operaciones reales."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-600">
                {isEnglish
                  ? "Useful capabilities that help reduce manual steps and keep records close to the process."
                  : "Capacidades concretas para reducir pasos manuales y mantener los registros cerca del proceso."}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {capabilities.map(({ icon: Icon, title, description }) => (
                <article key={title} className="flex gap-4 rounded-xl border border-slate-200 bg-[#f8faf9] p-5 shadow-sm transition-all hover:shadow-md hover:border-emerald-500/30">
                  <span className="h-fit rounded-lg bg-gradient-to-br from-[#059BAC]/15 to-[#6CCF63]/20 p-2.5 text-[#059BAC]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-950">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                  </div>
                </article>
              ))}
            </div>
            <p className="mt-5 text-xs leading-5 text-slate-500">
              {isEnglish
                ? "The platform supports records related to Resolution SRT 299/11. This description does not make a claim about legal validity."
                : "La plataforma permite gestionar registros vinculados a la Resolución SRT 299/11. Esta descripción no implica una afirmación sobre su validez legal."}
            </p>
          </div>
        </section>

        <section id="sectores" className="scroll-mt-20 border-y border-slate-200/80 bg-slate-50 py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-[#059BAC]">
                {isEnglish ? "Built for distributed work" : "Pensada para operaciones distribuidas"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight text-slate-950 sm:text-4xl">
                {isEnglish
                  ? "Wherever PPE moves between people and locations."
                  : "Donde el EPP se mueve entre personas y sedes."}
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {sectors.map(({ icon: Icon, name }) => (
                <div key={name} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-emerald-500/30">
                  <Icon className="h-5 w-5 shrink-0 text-[#059BAC]" />
                  <span className="text-sm font-semibold text-slate-800">{name}</span>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm leading-6 text-slate-600">
              {isEnglish
                ? "Different industries, similar operational challenges: distributed stock, field transfers and records that need to be easy to find."
                : "Distintos sectores, desafíos operativos compartidos: stock distribuido, movimientos en campo y registros que deben encontrarse fácilmente."}
            </p>
          </div>
        </section>

        <section id="confianza" className="scroll-mt-20 bg-white py-16 sm:py-20">
          <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-600">
                <ShieldCheck className="h-4 w-4" />
                {isEnglish ? "A practical approach" : "Una mirada operativa"}
              </div>
              <h2 className="landing-heading text-2xl tracking-tight text-slate-950 sm:text-3xl">
                {isEnglish
                  ? "Designed around how PPE is managed across a real operation."
                  : "Diseñada alrededor de cómo se gestiona el EPP en una operación real."}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-600">
                {isEnglish
                  ? "IfsinRem brings day-to-day inventory and delivery workflows together, from the warehouse to the worksite."
                  : "IfsinRem conecta circuitos cotidianos de inventario y entrega, desde el depósito hasta el frente de trabajo."}
              </p>
            </div>
            <a
              href={iproupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-[#059BAC] hover:text-[#059BAC]"
            >
              {isEnglish ? "Read the iProUP story" : "Leer la nota en iProUP"}
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        <section id="agendar-demo" className="scroll-mt-20 relative isolate overflow-hidden bg-[#07110d] py-16 text-white sm:py-20">
          <div className="pointer-events-none absolute -top-24 -right-24 h-[400px] w-[400px] rounded-full bg-[#059BAC]/20 blur-[110px]" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-[400px] w-[400px] rounded-full bg-[#6CCF63]/15 blur-[110px]" />

          <div className="relative mx-auto flex max-w-7xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-[#6CCF63]">
                {isEnglish ? "Start with your operation" : "Empecemos por tu operación"}
              </p>
              <h2 className="landing-heading mt-4 text-3xl tracking-tight sm:text-4xl">
                {isEnglish
                  ? "How much time does your team spend managing PPE manually?"
                  : "¿Cuánto tiempo pierde hoy tu equipo gestionando EPP manualmente?"}
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-300">
                {isEnglish
                  ? "See how IfsinRem can help organize stock, document deliveries and trace your operation."
                  : "Conocé cómo IfsinRem puede ayudarte a organizar el stock, documentar las entregas y dar trazabilidad a tu operación."}
              </p>
            </div>
            <button
              type="button"
              onClick={openCalendly}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#059BAC] to-[#22c55e] hover:from-[#048797] hover:to-[#16a34a] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.02]"
            >
              {isEnglish ? "Request an operational review" : "Solicitar diagnóstico operativo"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
