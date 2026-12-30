import { motion } from "framer-motion";
import { Reveal } from "./shared";
import type { LandingCopy } from "./copy";

const layer = {
  hidden: { opacity: 0, y: -70 },
  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 150, damping: 19 } },
} as const;

/** Las capas caen de abajo hacia arriba: registro común, módulos de hoy y lo que está en evaluación. */
export function PlatformSection({ copy }: { copy: LandingCopy["platform"] }) {
  return (
    <section id="plataforma" className="scroll-mt-16 bg-landing-ink py-[88px] text-white lg:py-36">
      <div className="mx-auto max-w-[1240px] px-6">
        <Reveal className="flex flex-wrap items-end justify-between gap-x-20 gap-y-7 lg:flex-nowrap">
          <h2 className="max-w-[720px] text-balance text-[clamp(36px,5.6vw,80px)] font-semibold leading-none tracking-[-0.05em]">{copy.title}</h2>
          <p className="max-w-[400px] text-pretty text-lg text-landing-fog">{copy.text}</p>
        </Reveal>

        <motion.div
          className="mt-14 flex flex-col gap-3 lg:mt-20"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          transition={{ staggerChildren: 0.22, staggerDirection: -1 }}
        >
          <motion.div variants={layer} className="grid gap-3 lg:grid-cols-4">
            <p className="text-landing-fog lg:order-last lg:self-center lg:pl-3">{copy.exploringLabel}</p>
            {copy.exploring.map((name) => (
              <div key={name} className="rounded-2xl border border-dashed border-[#5C7267] p-[22px] text-[19px] text-landing-fog">{name}</div>
            ))}
          </motion.div>
          <motion.div variants={layer} className="grid gap-3 lg:grid-cols-4">
            <p className="pt-3 lg:order-last lg:self-center lg:pl-3 lg:pt-0">{copy.availableLabel}</p>
            {copy.available.map((name) => (
              <div key={name} className="rounded-2xl bg-landing-mint px-[22px] py-[26px] text-[21px] font-medium tracking-[-0.02em] text-landing-ink">{name}</div>
            ))}
          </motion.div>
          <motion.div variants={layer} className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2.5 rounded-2xl bg-landing-green px-[26px] py-[30px]">
            <span className="text-[clamp(24px,2.6vw,34px)] font-semibold tracking-[-0.035em]">{copy.core}</span>
            <span className="text-lg">{copy.coreDetail}</span>
          </motion.div>
        </motion.div>

        <Reveal className="mt-16 flex flex-wrap gap-x-10 gap-y-3.5 text-lg text-landing-fog">
          <span className="text-white">{copy.industriesLabel}</span>
          {copy.industries.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
