import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { EASE_OUT, Reveal, RevealHeading } from "./shared";
import type { LandingCopy } from "./copy";

const RESOLUTION_URL = "https://www.argentina.gob.ar/normativa/nacional/180669/texto";
const SRT_URL = "https://www.srt.gob.ar/estadisticas/cf_ultimos_datos.php";
const linkClass =
  "inline-flex min-h-11 items-center gap-2 font-medium underline decoration-landing-fog underline-offset-4 hover:decoration-landing-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-ink";

/** Cuenta hasta el valor al entrar en pantalla. El texto final está siempre disponible para lectores de pantalla. */
function CountUp({ value, locale }: { value: number; locale: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion();
  const final = value.toLocaleString(locale);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduceMotion) {
      node.textContent = final;
      return;
    }
    if (!inView) return;
    const controls = animate(0, value, {
      duration: 1.8,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        node.textContent = Math.round(latest).toLocaleString(locale);
      },
    });
    return () => controls.stop();
  }, [final, inView, locale, reduceMotion, value]);

  return (
    <>
      <span className="sr-only">{final}</span>
      <span ref={ref} aria-hidden="true" className="tabular-nums">0</span>
    </>
  );
}

/** Por qué este problema puede ser una empresa grande: obligación, frecuencia y expansión. */
export function OpportunitySection({ copy, locale, investorMail }: { copy: LandingCopy["opportunity"]; locale: string; investorMail: string }) {
  return (
    <section id="oportunidad" className="mx-auto max-w-[1240px] scroll-mt-16 px-6 pb-24 lg:pb-36">
      <div className="border-t border-landing-edge pt-16 lg:pt-24">
        <div className="grid gap-x-24 gap-y-10 lg:grid-cols-2">
          <RevealHeading className="text-balance text-[clamp(36px,5vw,68px)] font-semibold leading-[1.02] tracking-[-0.05em]">{copy.title}</RevealHeading>
          <Reveal className="max-w-[520px]">
            <p className="text-pretty text-xl leading-[1.45] text-landing-soft">{copy.text}</p>
            <a href={RESOLUTION_URL} target="_blank" rel="noopener noreferrer" className={`${linkClass} mt-3`}>
              {copy.source}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </Reveal>
        </div>

        <Reveal className="mt-16 lg:mt-24">
          <p className="text-[clamp(52px,13.4vw,176px)] font-semibold leading-[.9] tracking-[-0.06em]">
            <CountUp value={copy.figure} locale={locale} />
          </p>
          <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-16 gap-y-3">
            <p className="max-w-[560px] text-pretty text-xl text-landing-soft">{copy.figureLabel}</p>
            <a href={SRT_URL} target="_blank" rel="noopener noreferrer" className="max-w-[420px] text-pretty text-sm text-landing-muted underline decoration-landing-fog underline-offset-4 hover:text-landing-ink">
              {copy.figureNote}
            </a>
          </div>
        </Reveal>

        <div className="mt-16 grid gap-x-10 gap-y-10 lg:mt-24 lg:grid-cols-3">
          {copy.reasons.map(({ title, text }, i) => (
            <Reveal key={title} delay={i * 0.1}>
              <h3 className="text-[26px] font-semibold tracking-[-0.04em]">{title}</h3>
              <p className="mt-2 max-w-[340px] text-pretty text-lg text-landing-soft">{text}</p>
            </Reveal>
          ))}
        </div>
        <a href={investorMail} className={`${linkClass} mt-10`}>
          {copy.investor}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
