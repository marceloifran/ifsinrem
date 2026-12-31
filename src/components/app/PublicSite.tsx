import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Calendar } from "lucide-react";
import { inkButton, useTx } from "@/components/app/kit";
import { PublicFrame } from "@/components/app/PublicFrame";
import Footer from "@/components/Footer";
import { Reveal } from "@/components/landing/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { openCalendly } from "@/utils/calendly";

/** Páginas del sitio que acompañan a la landing: Nosotros y Seguridad. */
export function PublicSite({ children, closing }: { children: ReactNode; closing: string }) {
  const tx = useTx();
  const { pathname } = useLocation();
  const links = [
    { to: "/nosotros", label: tx("Nosotros", "About") },
    { to: "/seguridad", label: tx("Seguridad", "Security") },
  ];
  return (
    <>
      <PublicFrame
        nav={
          <nav aria-label={tx("Sitio", "Site")} className="flex items-center">
            {links.map(({ to, label }) => (
              <Button key={to} asChild variant="ghost" className="max-sm:hidden">
                <Link to={to} aria-current={pathname === to ? "page" : undefined}>{label}</Link>
              </Button>
            ))}
            <Button asChild className="mx-1">
              <Link to="/auth">{tx("Ingresar", "Sign in")}</Link>
            </Button>
          </nav>
        }
      >
        <div className="flex flex-col gap-16 pt-4 md:gap-[88px] md:pt-10">
          {children}
          <Reveal>
            <section className="grid items-end gap-7 rounded-[28px] bg-landing-ground px-6 py-10 text-[#F0F3F1] outline outline-1 outline-landing-ring sm:px-10 sm:py-12 md:grid-cols-[minmax(0,1fr)_auto]">
              <h2 className="max-w-[16em] text-balance text-[34px] font-semibold leading-[1.04] tracking-[-0.05em] sm:text-[44px]">{closing}</h2>
              <Button size="lg" onClick={openCalendly} className={cn(inkButton, "justify-self-start")}>
                <Calendar aria-hidden="true" />
                {tx("Agendar 15 minutos", "Book 15 minutes")}
              </Button>
            </section>
          </Reveal>
        </div>
      </PublicFrame>
      <Footer />
    </>
  );
}

export function PublicRows({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section>
      <h2 className="mb-6 text-[34px] font-semibold leading-[1.04] tracking-[-0.05em] sm:text-[44px]">{title}</h2>
      {rows.map(([name, text]) => (
        <Reveal key={name} className="grid gap-x-12 gap-y-3 border-b border-landing-line py-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <h3 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.04em]">{name}</h3>
          <p className="max-w-[58ch] text-[17px] text-landing-soft">{text}</p>
        </Reveal>
      ))}
    </section>
  );
}
