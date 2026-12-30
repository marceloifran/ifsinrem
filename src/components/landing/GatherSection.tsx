import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Check, FileText, MessageCircle, Table2, type LucideIcon } from "lucide-react";
import { Signature, useMediaQuery } from "./shared";
import type { LandingCopy } from "./copy";

const ICONS: LucideIcon[] = [FileText, Table2, MessageCircle];
const WIDE = [{ x: -400, y: -80, rotate: -9 }, { x: 10, y: 95, rotate: 5 }, { x: 400, y: -55, rotate: 8 }];
const NARROW = [{ x: -28, y: -150, rotate: -7 }, { x: 26, y: 0, rotate: 5 }, { x: -14, y: 150, rotate: -4 }];

function Trace({ index, kind, detail, progress, from }: { index: number; kind: string; detail: string; progress: MotionValue<number>; from: (typeof WIDE)[number] }) {
  const range = [0.15, 0.62];
  const x = useTransform(progress, range, [from.x, 0]);
  const y = useTransform(progress, range, [from.y, 0]);
  const rotate = useTransform(progress, range, [from.rotate, 0]);
  const opacity = useTransform(progress, [0.58, 0.68], [1, 0]);
  const Icon = ICONS[index];
  return (
    <div className="absolute inset-0 grid place-items-center">
      <motion.div style={{ x, y, rotate, opacity }} className="flex w-[270px] items-center gap-4 rounded-2xl border border-landing-edge bg-landing-card p-5">
        <Icon className="h-6 w-6 shrink-0 text-landing-muted" />
        <div>
          <p className="font-medium">{kind}</p>
          <p className="text-sm text-landing-muted">{detail}</p>
        </div>
      </motion.div>
    </div>
  );
}

/** Los tres rastros de una entrega se juntan con el scroll y quedan como un registro firmado. */
export function GatherSection({ copy, signatureAlt, sample }: { copy: LandingCopy["gather"]; signatureAlt: string; sample: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const wide = useMediaQuery("(min-width: 1024px)");
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.7", "center 0.42"] });
  const opacity = useTransform(scrollYProgress, [0.58, 0.68], [0, 1]);
  const scale = useTransform(scrollYProgress, [0.58, 0.8], [0.9, 1]);
  const [joined, setJoined] = useState(false);
  useMotionValueEvent(scrollYProgress, "change", (value) => setJoined(value > 0.7));
  const signed = joined || !!reduceMotion;

  return (
    <div className="mx-auto max-w-[1240px] px-6 pb-24 lg:pb-36">
      <div ref={ref} role="img" aria-label={copy.label} className="relative h-[460px] overflow-x-clip lg:h-[440px]">
        {!reduceMotion &&
          copy.traces.map((trace, i) => (
            <Trace key={trace.kind} index={i} {...trace} progress={scrollYProgress} from={(wide ? WIDE : NARROW)[i]} />
          ))}
        <div className="absolute inset-0 grid place-items-center">
          <motion.div
            style={reduceMotion ? undefined : { opacity, scale }}
            className="w-full max-w-[360px] rounded-3xl border border-landing-edge bg-landing-card p-7"
          >
            <p className="text-sm text-landing-muted">{copy.record}</p>
            <p className="mt-1 text-[23px] font-semibold tracking-[-0.03em]">{copy.recordLines[0]}</p>
            <p className="mt-2 text-landing-soft">{copy.recordLines[1]}</p>
            <p className="text-landing-soft">{copy.recordLines[2]}</p>
            <div className="mt-4 border-b border-dashed border-landing-fog">
              <Signature drawn={signed} instant={!!reduceMotion} label={signatureAlt} className="text-landing-ink" duration={1.2} />
            </div>
            <p className="mt-4 flex items-center gap-2 font-medium text-landing-green">
              <Check className="h-4 w-4" />
              {copy.signed}
            </p>
          </motion.div>
        </div>
      </div>
      <p className="mt-3 text-center text-[13px] text-landing-muted">{sample}</p>
    </div>
  );
}
