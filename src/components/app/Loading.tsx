import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

/**
 * Espera única de la app: la pantalla o la ventana aparece entera recién cuando están todos sus datos.
 * El logo demora un instante en asomar para que una carga corta no parpadee.
 */
export function Loading({ className }: { className?: string }) {
  const { language } = useLanguage();
  return (
    <div role="status" aria-label={language === "en" ? "Loading" : "Cargando"} className={cn("grid min-h-[260px] w-full flex-1 place-items-center", className)}>
      <div className="animate-in fade-in [animation-delay:200ms] [animation-fill-mode:both]">
        <img src="/logo.png" alt="" width={48} height={48} className="h-12 w-12 animate-pulse rounded-[14px] object-cover" />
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
