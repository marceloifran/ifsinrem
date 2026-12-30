import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, MotionConfig, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import Footer from "@/components/Footer";
import LanguageSelector from "@/components/LanguageSelector";
import { CircuitSection } from "@/components/landing/CircuitSection";
import { ClaimSection } from "@/components/landing/ClaimSection";
import { landingCopy } from "@/components/landing/copy";
import { EvidenceSection } from "@/components/landing/EvidenceSection";
import { HeroStage } from "@/components/landing/HeroStage";
import { PlatformSection } from "@/components/landing/PlatformSection";
import { EASE_OUT, Reveal, Signature } from "@/components/landing/shared";
import { useLanguage } from "@/contexts/LanguageContext";
import { openCalendly } from "@/utils/calendly";

const iproupUrl =
  "https://www.iproup.com/startups/71259-startup-saltena-digitaliza-entregas-de-elementos-de-seguridad-y-se-expande-por-el-mundo";
const infopymesUrl = "https://infopymes.info/2026/11/ifsinrem-seguridad-laboral-pymes/";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-green";
const primaryButton = `inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-landing-ink font-medium text-white transition hover:bg-landing-green active:scale-[.97] ${focusRing}`;
const secondaryButton = `inline-flex h-[52px] items-center rounded-xl border px-6 text-[17px] font-medium transition-colors hover:border-landing-ink ${focusRing}`;

export default function Index() {
  const { language, t } = useLanguage();
  const copy = landingCopy[language];
  const [menuOpen, setMenuOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const closingRef = useRef<HTMLDivElement>(null);
  const closingInView = useInView(closingRef, { once: true, amount: 0.5 });

  const navItems = [
    { href: "#circuito", label: copy.nav.circuit },
    { href: "#evidencia", label: copy.nav.evidence },
    { href: "#plataforma", label: copy.nav.platform },
    { href: "#compania", label: copy.nav.company },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="landing-page min-h-screen bg-landing-paper text-landing-ink">
        <header className="sticky top-0 z-50 bg-landing-paper/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-3.5">
            <Link to="/" aria-label={copy.home} className={`flex min-h-11 items-center gap-2.5 text-[19px] font-semibold tracking-[-0.03em] ${focusRing}`}>
              <img src="/logo.png" alt="" className="h-[30px] w-[30px] rounded-lg" />
              ifsinrem
            </Link>
            <nav aria-label={copy.navLabel} className="hidden gap-8 text-[15px] lg:flex">
              {navItems.map(({ href, label }) => (
                <a key={href} href={href} className={`transition-colors hover:text-landing-green ${focusRing}`}>{label}</a>
              ))}
            </nav>
            <div className="flex items-center gap-1 text-[15px] sm:gap-2">
              <LanguageSelector className="text-landing-ink hover:bg-landing-mist hover:text-landing-ink" />
              <Link to="/auth" className={`mr-3 hidden hover:text-landing-green lg:inline ${focusRing}`}>{t("header.login")}</Link>
              <button type="button" onClick={openCalendly} className={`${primaryButton} hidden h-11 px-[18px] sm:inline-flex`}>{copy.demoShort}</button>
              <button
                type="button"
                aria-label={menuOpen ? copy.closeMenu : copy.openMenu}
                aria-expanded={menuOpen}
                aria-controls="mobile-navigation"
                onClick={() => setMenuOpen((open) => !open)}
                className={`grid h-11 w-11 place-items-center rounded-xl lg:hidden ${focusRing}`}
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
          {menuOpen && (
            <nav id="mobile-navigation" aria-label={copy.navLabel} className="flex flex-col border-t border-landing-line px-6 py-3 text-lg lg:hidden">
              {navItems.map(({ href, label }) => (
                <a key={href} href={href} onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center">{label}</a>
              ))}
              <Link to="/auth" className="flex min-h-12 items-center">{t("header.login")}</Link>
              <button type="button" onClick={openCalendly} className={`${primaryButton} my-2 h-[52px] sm:hidden`}>{copy.demoShort}</button>
            </nav>
          )}
        </header>

        <main>
          <section className="mx-auto max-w-[1240px] px-6 pt-9">
            <h1 className="text-[clamp(36px,7.6vw,108px)] font-semibold leading-[.98] tracking-[-0.055em]">
              {[copy.hero.line1, copy.hero.line2].map((line, i) => (
                <span key={line} className="-mb-[.12em] block overflow-hidden pb-[.12em]">
                  <motion.span
                    className={`block ${i === 1 ? "text-landing-green" : ""}`}
                    initial={{ y: "105%" }}
                    animate={{ y: "0%" }}
                    transition={{ duration: 1.1, ease: EASE_OUT, delay: i * 0.12 }}
                  >
                    {line}
                  </motion.span>
                </span>
              ))}
            </h1>
            <Reveal delay={0.15} className="mt-6 flex flex-wrap items-end justify-between gap-x-16 gap-y-7">
              <p className="max-w-[560px] text-pretty text-xl leading-[1.45] text-landing-soft">{copy.hero.text}</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={openCalendly} className={`${primaryButton} h-[52px] px-6 text-[17px]`}>
                  {copy.demo}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a href="#circuito" className={`${secondaryButton} border-[#C9D3CD]`}>{copy.hero.secondary}</a>
              </div>
            </Reveal>
            <Reveal delay={0.35} className="mt-14">
              <HeroStage copy={copy.stage} />
            </Reveal>
            <p className="ml-1 mt-3.5 text-[13px] text-landing-muted">{copy.sample}</p>
          </section>

          <section className="mx-auto max-w-[1240px] px-6 pt-14">
            <Reveal className="flex flex-wrap items-center gap-x-12 gap-y-3 border-t border-landing-line pt-7">
              <span className="text-landing-muted">{copy.press}</span>
              <a href={iproupUrl} target="_blank" rel="noopener noreferrer" className={`flex min-h-11 items-center ${focusRing}`}>
                <img src="/logos/logo-iproup.png" alt={copy.pressIproup} className="h-8 w-auto" />
              </a>
              <a href={infopymesUrl} target="_blank" rel="noopener noreferrer" className={`flex min-h-11 items-center text-[21px] font-semibold tracking-[-0.03em] hover:text-landing-green ${focusRing}`}>
                InfoPymes
              </a>
            </Reveal>
          </section>

          <ClaimSection text={copy.claim} />
          <CircuitSection copy={copy.circuit} signatureAlt={copy.stage.signatureAlt} qrAlt={copy.stage.qrAlt} />
          <EvidenceSection key={language} copy={copy.evidence} />
          <PlatformSection copy={copy.platform} />

          <section id="compania" className="mx-auto grid max-w-[1240px] scroll-mt-16 gap-10 px-6 py-[88px] lg:grid-cols-2 lg:gap-24 lg:py-36">
            <Reveal>
              <h2 className="text-balance text-[clamp(36px,5vw,68px)] font-semibold leading-[1.02] tracking-[-0.05em]">{copy.company.title}</h2>
            </Reveal>
            <Reveal className="flex max-w-[520px] flex-col items-start gap-5 text-xl text-landing-soft">
              <p className="text-pretty">{copy.company.text}</p>
              <button type="button" onClick={openCalendly} className={`flex min-h-11 items-center gap-2 font-medium text-landing-green ${focusRing}`}>
                {copy.company.talk}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </Reveal>
          </section>

          <section id="agendar-demo" className="scroll-mt-20 px-6 pb-6">
            <div className="mx-auto max-w-[1392px] rounded-[28px] bg-landing-mint px-6 py-[88px] lg:py-28">
              <div className="mx-auto grid max-w-[1192px] items-end gap-14 lg:grid-cols-2 lg:gap-20">
                <Reveal>
                  <h2 className="text-balance text-[clamp(42px,6.4vw,92px)] font-semibold leading-[.98] tracking-[-0.055em]">{copy.closing.title}</h2>
                  <div className="mt-9 flex flex-wrap gap-3">
                    <button type="button" onClick={openCalendly} className={`${primaryButton} h-[52px] px-6 text-[17px]`}>
                      {copy.demo}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <a
                      href={`mailto:contacto@ifsinrem.site?subject=${encodeURIComponent(copy.closing.investorSubject)}`}
                      className={`${secondaryButton} border-[#8FA89B]`}
                    >
                      {copy.closing.investor}
                    </a>
                  </div>
                </Reveal>
                <div ref={closingRef} className="border-b-2 border-dashed border-[#7E978A] pb-1">
                  <Signature drawn={closingInView} instant={!!reduceMotion} label={copy.stage.signatureAlt} className="text-landing-ink" duration={2} />
                </div>
              </div>
            </div>
          </section>
        </main>

        <Footer />
      </div>
    </MotionConfig>
  );
}
