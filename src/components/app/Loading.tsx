import { useLocation } from "react-router-dom";
import { SIGNATURE_PATH } from "@/components/landing/shared";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { useCountAsWaiting } from "./entry";
import { loadingLabel } from "./screens";

/** Una firma que se traza sobre su renglón, una y otra vez. */
export function SigningMark({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("w-[168px] border-b border-landing-edge", className)}>
      <svg viewBox="0 0 322 104" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="block w-full">
        <path d={SIGNATURE_PATH} pathLength={1} className="signing-stroke" />
      </svg>
    </div>
  );
}

/**
 * Espera única de la app: la pantalla o la ventana aparece entera recién cuando están todos sus datos.
 * Demora un instante en asomar para que una carga corta no parpadee.
 */
export function Loading({ className, label }: { className?: string; label?: string }) {
  const { language } = useLanguage();
  const { pathname } = useLocation();
  useCountAsWaiting();
  return (
    <div role="status" className={cn("grid min-h-[260px] w-full flex-1 place-items-center text-landing-ink", className)}>
      <div className="flex flex-col items-center gap-4 animate-in fade-in [animation-delay:200ms] [animation-duration:300ms] [animation-fill-mode:both]">
        <SigningMark />
        <p className="text-[15px] text-landing-muted">{label ?? loadingLabel(pathname, language)}</p>
      </div>
    </div>
  );
}

/** Espera a que la imagen esté lista para pintarse. Si falla o tarda demasiado, sigue sin ella. */
export function preloadImage(src?: string | null): Promise<void> {
  if (!src) return Promise.resolve();
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = image.onerror = () => resolve();
    setTimeout(resolve, 4000);
    image.src = src;
  });
}
