import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Check } from "lucide-react";
import { QrCode, Signature } from "./shared";
import type { LandingCopy } from "./copy";

const STOCK_BEFORE = 24;
const PHASES = ["waiting", "signing", "signed"] as const;
const PHASE_MS = { waiting: 1100, signing: 2100, signed: 5300 };

/** Secuencia del producto: la persona firma, el stock baja y se emite la constancia. */
export function HeroStage({ copy }: { copy: LandingCopy["stage"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.2 });
  const reduceMotion = useReducedMotion();
  // Llega apenas inclinado y se endereza a medida que se baja.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.15"] });
  const rotateX = useTransform(scrollYProgress, [0.3, 1], [14, 0]);
  const scale = useTransform(scrollYProgress, [0.3, 1], [0.94, 1]);
  const [step, setStep] = useState(0);
  const phase = reduceMotion ? "signed" : PHASES[step];
  const signed = phase === "signed";
  const stock = signed ? STOCK_BEFORE - 1 : STOCK_BEFORE;

  useEffect(() => {
    if (!inView || reduceMotion) return;
    const timer = window.setTimeout(() => setStep((current) => (current + 1) % PHASES.length), PHASE_MS[PHASES[step]]);
    return () => window.clearTimeout(timer);
  }, [inView, reduceMotion, step]);

  return (
    <div ref={ref} style={{ perspective: 1400 }}>
      <motion.div style={reduceMotion ? undefined : { rotateX, scale, transformOrigin: "50% 0%" }} className="rounded-[28px] bg-landing-stage p-5 lg:p-14">
        <div className="grid items-center gap-5 lg:grid-cols-3 lg:gap-14">
          <div className="flex flex-col gap-4 rounded-2xl bg-landing-card p-6">
            <div className="flex justify-between gap-3 text-sm text-landing-muted">
              <span>{copy.stockAt}</span>
              <span>{copy.helmet}</span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <motion.span
                key={stock}
                initial={reduceMotion ? false : { opacity: 0, y: -22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 18 }}
                className="text-[76px] font-semibold leading-none tracking-[-0.05em] tabular-nums"
              >
                {stock}
              </motion.span>
              <span className="text-landing-muted">{copy.units}</span>
            </div>
            <div className="grid grid-cols-12 gap-1" aria-hidden="true">
              {Array.from({ length: STOCK_BEFORE }, (_, i) => (
                <span key={i} className={`h-3.5 rounded-[3px] transition-colors duration-500 ${i < stock ? "bg-landing-ink" : "bg-landing-line"}`} />
              ))}
            </div>
            <p className="text-sm text-landing-muted">{copy.minimum}</p>
          </div>

          <div className="relative z-10 flex flex-col gap-4 rounded-[30px] bg-[#101312] px-[22px] pb-[22px] pt-[26px] text-[#F0F3F1] shadow-[0_30px_60px_-28px_rgba(0,0,0,.6)] dark:bg-[#050706] dark:ring-1 dark:ring-landing-edge lg:-mb-6 lg:-mt-[88px]">
            <div>
              <p className="text-sm text-white/65">{copy.delivery}</p>
              <p className="text-[23px] font-semibold tracking-[-0.03em]">Lucía Fernández</p>
            </div>
            <dl className="text-[15px]">
              {copy.items.map(([name, quantity]) => (
                <div key={name} className="flex justify-between border-t border-white/10 py-2.5">
                  <dt>{name}</dt>
                  <dd>{quantity}</dd>
                </div>
              ))}
            </dl>
            <div className="rounded-2xl bg-landing-card px-[18px] pb-3 pt-[18px]">
              <div className="border-b border-dashed border-landing-fog">
                <Signature drawn={phase !== "waiting"} instant={!!reduceMotion} label={copy.signatureAlt} />
              </div>
              <p className="mt-2 text-[13px] text-landing-muted">{copy.signature}</p>
            </div>
            <motion.div
              animate={{ scale: signed && !reduceMotion ? [0.96, 1] : 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 14 }}
              className={`flex h-12 items-center justify-center rounded-xl font-medium transition-colors duration-300 ${signed ? "bg-[#62C999] text-[#09140F]" : "bg-white/10 text-white/90"}`}
            >
              {signed ? copy.registered : copy.waiting}
            </motion.div>
          </div>

          <motion.div
            animate={signed && !reduceMotion ? { rotate: [-2.5, 0], scale: [1.04, 1] } : { rotate: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 13 }}
            className="flex flex-col gap-4 rounded-2xl bg-landing-card p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-landing-muted">{copy.record}</p>
                <p className="text-[23px] font-semibold tracking-[-0.03em]">{signed ? copy.issued : copy.pending}</p>
              </div>
              <QrCode label={copy.qrAlt} className={`h-[76px] w-[76px] shrink-0 transition-opacity duration-500 ${signed ? "" : "opacity-[.14]"}`} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-landing-muted">{copy.date}</dt>
              <dd>{copy.dateValue}</dd>
              <dt className="text-landing-muted">{copy.place}</dt>
              <dd>{copy.placeValue}</dd>
              <dt className="text-landing-muted">Hash</dt>
              <dd className="font-mono text-[13px]">{signed ? "9f2c41…e07ab3" : copy.noHash}</dd>
            </dl>
            <p className={`flex items-center gap-2 text-[15px] font-medium ${signed ? "text-landing-green" : "text-landing-muted"}`}>
              {signed && <Check className="h-4 w-4" aria-hidden="true" />}
              {signed ? copy.verifiable : copy.issuedOnSign}
            </p>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
