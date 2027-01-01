import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { QR_PATH, QR_SIZE } from "./qrPath";

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const SIGNATURE_PATH =
  "M18 78 C30 20 52 8 48 34 C44 62 22 92 40 88 C58 84 66 58 72 60 C78 62 66 84 78 82 C90 80 92 58 104 58 C96 58 90 82 102 82 C112 82 114 60 120 60 C118 72 116 82 124 82 C134 82 138 58 150 58 C140 62 136 84 148 82 C158 80 162 62 164 58 C162 74 160 84 170 80 C196 66 204 20 226 18 C214 40 208 70 202 96 C206 70 216 50 262 42 C240 60 236 74 250 70 C270 64 284 58 304 62";

/** Aparece subiendo al entrar en pantalla. */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 36 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.9, ease: EASE_OUT, delay }}
    >
      {children}
    </motion.div>
  );
}

const headingContainer = { hidden: {}, visible: { transition: { staggerChildren: 0.045 } } };
const headingWord = {
  hidden: { y: "110%" },
  visible: { y: "0%", transition: { duration: 0.95, ease: EASE_OUT } },
};

/** Título de sección: cada palabra sube desde su propia línea al entrar en pantalla. */
export function RevealHeading({ children, className }: { children: string; className?: string }) {
  return (
    <motion.h2
      key={children} // al cambiar de idioma el título se vuelve a montar y se anima de nuevo
      className={className}
      variants={headingContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.4 }}
    >
      {children.split(" ").map((word, i) => (
        <span key={`${i}-${word}`}>
          <span className="-mb-[.16em] inline-block overflow-hidden pb-[.16em] pr-[.04em] -mr-[.04em] align-bottom">
            <motion.span className="inline-block" variants={headingWord}>
              {word}
            </motion.span>
          </span>{" "}
        </span>
      ))}
    </motion.h2>
  );
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/** Firma que se dibuja cuando `drawn` pasa a true. */
export function Signature({
  drawn,
  label,
  className = "text-landing-green",
  duration = 1.9,
  instant = false,
}: {
  drawn: boolean;
  label: string;
  className?: string;
  duration?: number;
  instant?: boolean;
}) {
  return (
    <svg viewBox="0 0 322 110" role="img" aria-label={label} className={`block w-full ${className}`}>
      <motion.path
        d={SIGNATURE_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ pathLength: drawn ? 1 : 0, opacity: drawn ? 1 : 0 }}
        transition={
          drawn && !instant
            ? { pathLength: { duration, ease: "easeInOut" }, opacity: { duration: 0.05 } }
            : { duration: 0 }
        }
      />
    </svg>
  );
}

export function QrCode({ label, className }: { label: string; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={QR_PATH} fill="currentColor" />
    </svg>
  );
}
