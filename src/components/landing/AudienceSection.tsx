import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { EASE_OUT, Reveal, RevealHeading } from "./shared";
import type { LandingCopy } from "./copy";

/** Quién compra y usa el producto, contado con la pregunta que cada uno necesita responder. */
export function AudienceSection({ copy }: { copy: LandingCopy["audience"] }) {
  const bandRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: bandRef, offset: ["start end", "end start"] });
  const x = useTransform(scrollYProgress, [0, 1], ["0%", "-42%"]);

  return (
    <section id="para-quien" className="scroll-mt-10 overflow-x-clip pb-20 pt-10 lg:pb-28">
      <div className="mx-auto max-w-[1240px] px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-20 gap-y-6 lg:flex-nowrap">
          <RevealHeading className="max-w-[760px] text-balance text-[clamp(36px,5vw,68px)] font-semibold leading-[1.02] tracking-[-0.05em]">{copy.title}</RevealHeading>
          <Reveal className="max-w-[380px]">
            <p className="text-pretty text-lg text-landing-soft">{copy.text}</p>
          </Reveal>
        </div>
        <ul className="mt-14 lg:mt-20">
          {copy.roles.map(({ role, question, answer }, i) => (
            <li key={role} className="relative">
              <motion.span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px origin-left bg-landing-edge"
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1.1, ease: EASE_OUT, delay: i * 0.08 }}
              />
              <Reveal delay={i * 0.08} className="grid gap-x-10 gap-y-3 py-8 lg:grid-cols-[210px_1fr_320px] lg:items-baseline lg:py-10">
                <p className="text-landing-muted">{role}</p>
                <h3 className="text-balance text-[clamp(26px,3vw,40px)] font-semibold leading-[1.1] tracking-[-0.04em]">{question}</h3>
                <p className="text-pretty text-lg text-landing-soft">{answer}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
      <div ref={bandRef} className="mt-10 lg:mt-16">
        <motion.div
          style={reduceMotion ? undefined : { x }}
          className={`flex gap-x-12 px-6 text-[clamp(34px,5vw,68px)] font-semibold tracking-[-0.05em] text-landing-fog ${reduceMotion ? "flex-wrap" : "w-max"}`}
        >
          {[false, true].map((copyOfList) =>
            copyOfList && reduceMotion ? null : (
              <ul key={String(copyOfList)} aria-hidden={copyOfList || undefined} className={`flex gap-x-12 ${reduceMotion ? "flex-wrap" : "whitespace-nowrap"}`}>
                {copy.industries.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ),
          )}
        </motion.div>
      </div>
    </section>
  );
}
