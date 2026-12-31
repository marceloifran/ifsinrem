import { useEffect, type ComponentType, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, Clock, Minus, Plus, Search, TriangleAlert, Truck, type LucideProps } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EASE_OUT } from "@/components/landing/shared";
import { ThemeToggle } from "@/components/landing/ThemeToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

/** Texto corto en los dos idiomas: tx("Guardar", "Save"). */
export function useTx() {
  const { language } = useLanguage();
  return (es: string, en: string) => (language === "en" ? en : es);
}

/** Fecha corta. Las fechas sin hora se leen como día local para que no se corran. */
export function useShortDate() {
  const { language } = useLanguage();
  return (value?: string | null, withYear = false) => {
    if (!value) return "";
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
    if (Number.isNaN(date.getTime())) return "";
    return date
      .toLocaleDateString(language === "en" ? "en-US" : "es-AR", {
        day: "numeric",
        month: "short",
        ...(withYear ? { year: "numeric" } : {}),
      })
      .replace(/\./g, "")
      .replace(/ de /g, " ");
  };
}

export function Rise({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: EASE_OUT, delay }}
    >
      {children}
    </motion.div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-[1360px] flex-col gap-9 px-4 pb-16 pt-7 sm:px-6 md:gap-11 md:px-10 md:pt-12",
        className,
      )}
    >
      {children}
    </main>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <Rise>
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <h1 className="text-balance text-[38px] font-semibold leading-[1.02] tracking-[-0.05em] md:text-[52px]">{title}</h1>
          {description && <p className="max-w-[56ch] text-[17px] leading-normal text-landing-soft">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
      </header>
    </Rise>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-[26px] font-semibold leading-[1.1] tracking-[-0.04em]">{children}</h2>
      {action}
    </div>
  );
}

export function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Rise delay={0.08}>
      <section className={cn("rounded-[28px] bg-landing-stage p-5 sm:p-9", className)}>{children}</section>
    </Rise>
  );
}

/** Tarjeta negra: el paso que sigue. Va oscura en los dos modos. */
export function InkCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-[30px] bg-landing-ground px-[22px] pb-[22px] pt-[26px] text-[#F0F3F1] shadow-[0_30px_60px_-28px_rgba(0,0,0,.6)] outline outline-1 outline-landing-ring",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function InkRow({ children, value }: { children: ReactNode; value?: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-t border-[#2B302E] pt-3 text-[15px]">
      <span className="min-w-0">{children}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

export const inkButton = "bg-[#F0F3F1] text-[#101312] hover:bg-[#F0F3F1]/85 focus-visible:ring-[#F0F3F1] focus-visible:ring-offset-landing-ground";

export function BigNumber({ value, unit, className }: { value: ReactNode; unit?: ReactNode; className?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-2.5">
      <span className={cn("text-[64px] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-[76px]", className)}>{value}</span>
      {unit && <span className="text-base text-landing-muted">{unit}</span>}
    </div>
  );
}

type Tone = "ink" | "green" | "warn";
const toneBg: Record<Tone, string> = { ink: "bg-landing-ink", green: "bg-landing-green", warn: "bg-landing-warn" };

/** Un bloque por unidad cuando entra; si no, se reparte en proporción. */
export function Blocks({ total, on, columns = 12, tone = "ink", offTone, max = 48, className = "h-3.5" }: {
  total: number; on: number; columns?: number; tone?: Tone; offTone?: Tone; max?: number; className?: string;
}) {
  const count = Math.min(Math.max(total, 1), max);
  let filled = total > 0 ? Math.round((on / total) * count) : 0;
  if (on > 0 && filled === 0) filled = 1;
  if (on < total && filled === count) filled = count - 1;
  return (
    <motion.div
      aria-hidden="true"
      className="grid origin-left gap-1"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 1, ease: EASE_OUT, delay: 0.1 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn("rounded-[3px]", className, i < filled ? toneBg[tone] : offTone ? toneBg[offTone] : "bg-landing-line")} />
      ))}
    </motion.div>
  );
}

export function Bar({ value, tone = "ink", className = "h-2" }: { value: number; tone?: Tone; className?: string }) {
  const width = Math.min(100, Math.max(0, value || 0));
  return (
    <div aria-hidden="true" className={cn("rounded bg-landing-line", className)}>
      <motion.div
        className={cn("h-full origin-left rounded", toneBg[tone])}
        style={{ width: `${width}%` }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 1, ease: EASE_OUT, delay: 0.1 }}
      />
    </div>
  );
}

const statusKinds: Record<string, { icon: ComponentType<LucideProps>; color: string }> = {
  ok: { icon: Check, color: "text-landing-green" },
  warn: { icon: TriangleAlert, color: "text-landing-warn" },
  wait: { icon: Clock, color: "text-landing-warn" },
  moving: { icon: Truck, color: "text-landing-soft" },
  off: { icon: Minus, color: "text-landing-muted" },
};

export function Status({ kind, children, className }: { kind: "ok" | "warn" | "wait" | "moving" | "off"; children: ReactNode; className?: string }) {
  const { icon: Icon, color } = statusKinds[kind];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium", color, className)}>
      <Icon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

export function IconButton({ label, icon: Icon, onClick, className, disabled }: {
  label: string; icon: ComponentType<LucideProps>; onClick?: () => void; className?: string; disabled?: boolean;
}) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={cn("text-landing-muted hover:text-landing-ink", className)}>
      <Icon className="!h-[17px] !w-[17px]" aria-hidden="true" />
    </Button>
  );
}

export function TwoLines({ title, sub, className }: { title: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-[3px]", className)}>
      <span className="font-medium">{title}</span>
      {sub && <span className="text-sm font-normal text-landing-muted">{sub}</span>}
    </div>
  );
}

export interface SegmentOption<T extends string> { value: T; label: string; count?: number }

export function Segments<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (value: T) => void; options: SegmentOption<T>[]; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 self-start overflow-x-auto rounded-[14px] bg-landing-stage p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[15px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-landing-ink",
            option.value === value ? "bg-landing-card text-landing-ink" : "text-landing-soft hover:text-landing-ink",
          )}
        >
          {option.label}
          {option.count !== undefined && <span className="font-normal text-landing-muted">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder, className }: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative min-w-0 flex-[1_1_260px]", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-landing-muted" aria-hidden="true" />
      <Input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-[42px]" />
    </div>
  );
}

export function Field({ label, htmlFor, hint, children, className }: { label: ReactNode; htmlFor?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-sm text-landing-muted">{hint}</p>}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = Number.MAX_SAFE_INTEGER, label, id, large }: {
  value: number; onChange: (value: number) => void; min?: number; max?: number; label: string; id?: string; large?: boolean;
}) {
  const tx = useTx();
  const set = (next: number) => onChange(Math.min(max, Math.max(min, Number.isFinite(next) ? next : min)));
  const size = large ? "h-12 w-12" : "h-11 w-11";
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon" className={size} aria-label={tx("Restar uno", "Subtract one")} disabled={value <= min} onClick={() => set(value - 1)}>
        <Minus aria-hidden="true" />
      </Button>
      <input
        id={id}
        aria-label={label}
        type="number"
        inputMode="numeric"
        min={min}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(parseInt(e.target.value, 10))}
        className={cn(
          "w-[76px] rounded-xl bg-transparent text-center font-semibold leading-none tracking-[-0.04em] tabular-nums [appearance:textfield] focus-visible:outline focus-visible:outline-2 focus-visible:outline-landing-ink [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          large ? "h-12 text-[34px]" : "h-11 text-[28px]",
        )}
      />
      <Button type="button" variant="outline" size="icon" className={size} aria-label={tx("Sumar uno", "Add one")} disabled={value >= max} onClick={() => set(value + 1)}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Recorrido entre dos sedes. El camión marca lo que todavía viaja. */
export function RouteLine({ from, to, state }: { from: string; to: string; state: "draft" | "moving" | "ok" | "warn" }) {
  const tone = state === "ok" ? "bg-landing-green" : state === "warn" ? "bg-landing-warn" : "bg-landing-ink";
  const progress = state === "draft" ? 0 : state === "moving" ? 58 : 100;
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[17px] font-medium">
      <span>{from}</span>
      <span aria-hidden="true" className="order-last flex min-w-[140px] flex-[1_1_100%] items-center gap-3.5 sm:order-none sm:flex-[1_1_60px]">
        <span className={cn("h-3.5 w-3.5 shrink-0 rounded-full", tone)} />
        <span className="relative h-0.5 flex-1 bg-landing-edge">
          <motion.span
            className={cn("absolute left-0 top-0 h-0.5 origin-left", tone)}
            style={{ width: `${progress}%` }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.1, ease: EASE_OUT }}
          />
          {state === "moving" && (
            <motion.span
              className="absolute -top-4 grid h-[34px] w-[34px] place-items-center rounded-[11px] bg-landing-ink text-landing-paper"
              initial={{ left: "0%" }}
              animate={{ left: `calc(${progress}% - 17px)` }}
              transition={{ duration: 1.1, ease: EASE_OUT }}
            >
              <Truck className="h-[17px] w-[17px]" />
            </motion.span>
          )}
        </span>
        <span className={cn("h-3.5 w-3.5 shrink-0 rounded-full", progress === 100 ? tone : "border-2 border-landing-edge")} />
      </span>
      <span className="ml-auto sm:ml-0">{to}</span>
    </div>
  );
}

export function EmptyState({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 py-14", className)}>
      <p className="text-balance text-[28px] font-semibold leading-tight tracking-[-0.04em]">{title}</p>
      {description && <p className="max-w-[52ch] text-base text-landing-soft">{description}</p>}
      {action && <div className="mt-2 flex flex-wrap gap-2.5">{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  const tx = useTx();
  return (
    <div role="status" aria-label={tx("Cargando", "Loading")} className="flex animate-pulse flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex justify-between gap-8 border-t border-landing-line py-5">
          <span className="h-[18px] w-[34%] rounded-lg bg-landing-line" />
          <span className="h-[18px] w-[22%] rounded-lg bg-landing-line" />
          <span className="h-[18px] w-24 rounded-lg bg-landing-line" />
        </div>
      ))}
    </div>
  );
}

/** Ventana con panel lateral de resumen. Se usa dentro de DialogContent con la clase splitDialog. */
export const splitDialog = "max-w-[940px] gap-0 p-0 sm:p-0";
export function DialogSplit({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="flex flex-wrap">
      <div className="flex min-w-0 flex-[999_1_400px] flex-col gap-6 p-6 sm:p-8">{children}</div>
      <div className="flex min-w-0 flex-[1_1_290px] flex-col justify-center gap-5 bg-landing-stage px-7 py-8">{aside}</div>
    </div>
  );
}

/** Logo con el nombre en minúscula, igual que en la landing. */
export function Brand({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-[-0.03em]">
      <img src="/logo.png" alt={compact ? "ifsinrem" : ""} width={30} height={30} className="block h-[30px] w-[30px] rounded-lg object-cover" />
      {!compact && "ifsinrem"}
    </span>
  );
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | ifsinrem`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

/** Botón de tema con las etiquetas de la app. */
export function AppThemeToggle() {
  const tx = useTx();
  return <ThemeToggle toDark={tx("Pasar a modo oscuro", "Switch to dark mode")} toLight={tx("Pasar a modo claro", "Switch to light mode")} />;
}

export function useRoleLabel() {
  const tx = useTx();
  return (role?: string | null) => {
    switch (role) {
      case "owner": return tx("Dueño", "Owner");
      case "admin": return tx("Administrador", "Administrator");
      case "responsable":
      case "supervisor": return tx("Supervisor", "Supervisor");
      default: return tx("Operario", "Worker");
    }
  };
}

export function useMovementLabel() {
  const tx = useTx();
  const labels: Record<string, string> = {
    ingreso_inicial: tx("Stock inicial", "Opening stock"),
    ingreso_compra: tx("Ingreso por compra", "Purchase"),
    transferencia_despacho: tx("Salida por transferencia", "Transfer out"),
    transferencia_recepcion: tx("Entrada por transferencia", "Transfer in"),
    entrega_epp: tx("Entrega de EPP", "PPE delivery"),
    consumo_interno: tx("Consumo interno", "Internal use"),
    asignacion_activo: tx("Asignación de equipo", "Equipment assigned"),
    devolucion_activo: tx("Devolución de equipo", "Equipment returned"),
    ajuste_inventario: tx("Ajuste de conteo", "Count adjustment"),
    baja_deterioro: tx("Baja por deterioro", "Written off"),
  };
  return (type: string) => labels[type] ?? type.replace(/_/g, " ");
}
