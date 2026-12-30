import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.22, 1]);
  return <motion.span style={{ opacity }}>{children} </motion.span>;
}

/** El problema, contado palabra por palabra a medida que se baja. */
export function ClaimSection({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = text.split(" ");

  return (
    <section id="problema" className="mx-auto max-w-[1240px] scroll-mt-20 px-6 pb-10 pt-24 lg:pt-40">
      <p
        ref={ref}
        className="relative text-pretty text-[clamp(30px,4.7vw,66px)] font-medium leading-[1.1] tracking-[-0.045em]"
      >
        {reduceMotion
          ? text
          : words.map((word, i) => (
              <Word key={`${i}-${word}`} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
                {word}
              </Word>
            ))}
      </p>
    </section>
  );
}
