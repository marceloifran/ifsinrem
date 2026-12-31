import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AppThemeToggle, Brand, useTx } from "@/components/app/kit";
import LanguageSelector from "@/components/LanguageSelector";
import { cn } from "@/lib/utils";

/** Marco de las páginas que se ven sin entrar al sistema. */
export function PublicFrame({ children, nav, className }: { children: ReactNode; nav?: ReactNode; className?: string }) {
  const tx = useTx();
  return (
    <div className={cn("mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col gap-11 px-4 pb-16 pt-7 sm:px-8", className)}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/" aria-label={tx("ifsinrem, ir al inicio", "ifsinrem, go to home")} className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-ink">
          <Brand />
        </Link>
        <div className="flex flex-wrap items-center gap-1">
          {nav}
          <LanguageSelector />
          <AppThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-11">{children}</main>
    </div>
  );
}
