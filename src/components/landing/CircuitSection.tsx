import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Check, HardHat } from "lucide-react";
import { EASE_OUT, QrCode, RevealHeading, Signature, useMediaQuery } from "./shared";
import type { LandingCopy } from "./copy";

const STEP_MS = 4200;
const SPRING = { stiffness: 120, damping: 22 };

/**
 * Recorrido depósito, despacho, recepción y entrega.
 * En escritorio la sección queda fija y el scroll mueve el casco; en celular avanza sola hasta que alguien elige una etapa.
 */
export function CircuitSection({ copy, signatureAlt, qrAlt }: { copy: LandingCopy["circuit"]; signatureAlt: string; qrAlt: string }) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduceMotion = useReducedMotion();
  const roomToPin = useMediaQuery("(min-width: 1024px) and (min-height: 700px)");
  const pinned = roomToPin && !reduceMotion;
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const count = copy.steps.length;
  const current = copy.steps[step];

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const line = useSpring(0, SPRING);
  const helmetLeft = useTransform(line, (value) => `${value * 100}%`);

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (!pinned) return;
    setStep(Math.min(count - 1, Math.floor(value * count)));
    line.set(Math.min(1, Math.max(0, (value * count - 0.5) / (count - 1))));
  });

  useEffect(() => {
    if (pinned) return;
    if (reduceMotion) line.jump(step / (count - 1));
    else line.set(step / (count - 1));
  }, [count, line, pinned, reduceMotion, step]);

  useEffect(() => {
    if (!inView || touched || reduceMotion || pinned) return;
    const timer = window.setTimeout(() => setStep((value) => (value + 1) % count), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [count, inView, pinned, reduceMotion, step, touched]);

  const goTo = (index: number) => {
    const section = ref.current;
    if (!pinned || !section) {
      setTouched(true);
      setStep(index);
      return;
    }
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + ((index + 0.5) / count) * travel, behavior: "smooth" });
  };

  return (
    <section
      id="circuito"
      ref={ref}
      className={`bg-landing-mist ${pinned ? "h-[340vh]" : "scroll-mt-16 py-[88px] lg:py-[104px]"}`}
    >
      <div className={`mx-auto max-w-[1240px] px-6 ${pinned ? "sticky top-0 flex h-screen flex-col justify-center pt-16" : ""}`}>
        <RevealHeading
          className={`max-w-[860px] text-balance font-semibold leading-[1.02] tracking-[-0.05em] ${pinned ? "text-[clamp(38px,6.4vh,64px)]" : "text-[clamp(36px,5vw,68px)]"}`}
        >
          {copy.title}
        </RevealHeading>

        <div className={`relative ${pinned ? "mt-[4.5vh]" : "mt-12"}`}>
          <div aria-hidden="true" className="absolute left-[12.5%] right-[12.5%] top-[21px] h-0.5 bg-landing-edge">
            <motion.div className="h-0.5 origin-left bg-landing-ink" style={{ scaleX: line }} />
            <motion.div
              className={`pointer-events-none absolute -top-[21px] z-10 -ml-[22px] grid h-11 w-11 place-items-center rounded-[13px] transition-colors duration-500 ${step === count - 1 ? "bg-landing-green text-landing-ongreen" : "bg-landing-ink text-landing-paper"}`}
              style={{ left: helmetLeft }}
            >
              <HardHat className="h-6 w-6" />
            </motion.div>
          </div>
          <div className="grid grid-cols-4">
            {copy.steps.map(({ label }, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={i === step}
                onClick={() => goTo(i)}
                className={`flex flex-col items-center gap-3.5 rounded-xl px-1 text-[13px] tracking-[-0.02em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-ink sm:text-lg ${i === step ? "font-semibold" : "text-landing-muted"}`}
              >
                <span className={`m-[15px] h-3.5 w-3.5 rounded-full transition-colors duration-300 ${i <= step ? "bg-landing-ink" : "bg-landing-fog"}`} />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className={`grid items-center rounded-3xl bg-landing-card p-6 ${pinned ? "mt-[4vh] min-h-[340px] px-14 py-8" : "mt-12 min-h-[380px] lg:p-14"}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
              className="grid items-center gap-10 lg:grid-cols-2 lg:gap-[72px]"
            >
              <div>
                <h3 className="text-balance text-[clamp(26px,2.8vw,38px)] font-semibold leading-[1.1] tracking-[-0.04em]">{current.title}</h3>
                <p className="mt-4 max-w-[440px] text-pretty text-lg text-landing-soft">{current.text}</p>
              </div>
              <div className="flex min-h-[268px] flex-col justify-center">
                {step === 0 && (
                  <ul className="text-[17px]">
                    {copy.sites.map(({ name, quantity, share, low }, i) => (
                      <li key={name} className="border-t border-landing-line py-4">
                        <div className="flex justify-between gap-4">
                          <span className="font-medium">{name}</span>
                          <span className="tabular-nums">{quantity}</span>
                        </div>
                        <div className="mt-2.5 h-2 rounded bg-landing-line/70">
                          <motion.div
                            className={`h-2 origin-left rounded ${low ? "bg-landing-warn" : "bg-landing-ink"}`}
                            style={{ width: `${share}%` }}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.9, ease: EASE_OUT, delay: i * 0.1 }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {step === 1 && (
                  <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-landing-line p-6">
                    <QrCode label={qrAlt} className="h-32 w-32 shrink-0" />
                    <div className="flex flex-[1_1_180px] flex-col gap-1.5">
                      <span className="text-landing-muted">{copy.waybill}</span>
                      <span className="font-mono text-2xl tracking-tight">TRF-7890</span>
                      <span>{copy.route}</span>
                      <span>{copy.load}</span>
                      <span className="font-medium">{copy.inTransit}</span>
                    </div>
                  </div>
                )}
                {step === 2 && (
                  <div className="flex flex-wrap items-center gap-7">
                    <div className="relative rounded-[22px] bg-[#101312] p-6 text-[#F0F3F1] dark:bg-[#050706]">
                      <QrCode label={qrAlt} className="h-32 w-32" />
                      {!reduceMotion && (
                        <motion.span
                          aria-hidden="true"
                          className="absolute inset-x-3.5 top-6 h-[3px] rounded bg-[#62C999]"
                          animate={{ y: [0, 125, 0] }}
                          transition={{ duration: 1.8, ease: "easeInOut", repeat: 1 }}
                        />
                      )}
                    </div>
                    <dl className="flex-[1_1_180px] text-[17px]">
                      {copy.reception.map(([name, value], i) => (
                        <div key={name} className={`flex justify-between border-t border-landing-line py-3.5 ${i === 2 ? "font-semibold" : ""}`}>
                          <dt>{name}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                {step === 3 && (
                  <div className="rounded-2xl border border-landing-line p-6">
                    <div className="flex justify-between gap-4">
                      <span className="font-medium">Lucía Fernández</span>
                      <span className="text-right text-landing-muted">{copy.delivered}</span>
                    </div>
                    <div className="mt-4 border-b border-dashed border-landing-fog">
                      <DrawOnMount label={signatureAlt} />
                    </div>
                    <p className="mt-4 flex items-center gap-2 font-medium text-landing-green">
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {copy.recordIssued}
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3.5 text-[13px] text-landing-muted">{copy.sample}</p>
      </div>
    </section>
  );
}

function DrawOnMount({ label }: { label: string }) {
  const reduceMotion = useReducedMotion();
  const [drawn, setDrawn] = useState(!!reduceMotion);
  useEffect(() => setDrawn(true), []);
  return (
    <div className="max-w-[320px]">
      <Signature drawn={drawn} instant={!!reduceMotion} label={label} duration={1.7} />
    </div>
  );
}
