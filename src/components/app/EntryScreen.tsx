import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { EASE_OUT } from "@/components/landing/shared";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEntry, setWelcome, type Welcome } from "./entry";
import { Brand } from "./kit";
import { SigningMark } from "./Loading";
import { isPrivatePath, loadingLabel } from "./screens";

/** El saludo tiene que llegar a leerse aunque los datos estén enseguida. */
const GREETING_MS = 1600;
/** Entre dos esperas seguidas hay un instante sin ninguna: no cuenta como pantalla lista. */
const SETTLE_MS = 120;
/** Si algo no responde se muestra la app igual, con su menú y su salida. */
const GIVE_UP_MS = 10000;

function greetingFor(welcome: Welcome, name: string | undefined, english: boolean) {
  const hour = new Date().getHours();
  const text = welcome === "new"
    ? english ? "Welcome" : "Te damos la bienvenida"
    : hour >= 5 && hour < 12
      ? english ? "Good morning" : "Buenos días"
      : hour >= 12 && hour < 20
        ? english ? "Good afternoon" : "Buenas tardes"
        : english ? "Good evening" : "Buenas noches";
  const firstName = name?.trim().split(/\s+/)[0];
  return firstName ? `${text}, ${firstName}` : text;
}

/**
 * Entrada al sistema: cubre todo hasta que la primera pantalla está completa y después la descubre de una vez.
 * Si la persona acaba de ingresar, la saluda.
 */
export function EntryScreen() {
  const { user, profile, isLoading } = useAuth();
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const { waiting, welcome } = useEntry();
  const [entered, setEntered] = useState(false);
  const [greetedAt, setGreetedAt] = useState<number | null>(null);

  const visible = !entered && (isPrivatePath(pathname) ? isLoading || !!user : !!welcome && !!user);
  const greeting = visible && welcome && !isLoading ? greetingFor(welcome, profile?.name, language === "en") : null;
  const greeted = !!greeting;
  const ready = visible && !isLoading && isPrivatePath(pathname) && waiting === 0;

  useEffect(() => {
    if (greeted) setGreetedAt(Date.now());
  }, [greeted]);

  // Al salir de la cuenta, la próxima entrada vuelve a empezar.
  useEffect(() => {
    if (!user && !isLoading) setEntered(false);
  }, [user, isLoading]);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => setEntered(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!ready || (welcome && !greetedAt)) return;
    const left = welcome && greetedAt ? greetedAt + GREETING_MS - Date.now() : 0;
    const timer = setTimeout(() => setEntered(true), Math.max(SETTLE_MS, left));
    return () => clearTimeout(timer);
  }, [ready, welcome, greetedAt]);

  useEffect(() => {
    if (!entered) return;
    setWelcome(null);
    setGreetedAt(null);
  }, [entered]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="entrada"
          role="status"
          className="fixed inset-0 z-[60] flex flex-col bg-landing-paper px-4 py-7 text-landing-ink sm:px-12"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        >
          <Brand />
          <div className="flex flex-1 flex-col items-center justify-center gap-7 pb-16 text-center">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.2 }}>
              <SigningMark className="w-[200px]" />
            </motion.div>
            {/* Alto fijo: el trazo no se corre cuando aparece el saludo. */}
            <div className="flex min-h-[132px] flex-col items-center gap-3 sm:min-h-[104px]">
              {greeting ? (
                <motion.div
                  className="flex flex-col items-center gap-3"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease: EASE_OUT }}
                >
                  <p className="text-balance text-[38px] font-semibold leading-[1.04] tracking-[-0.05em] sm:text-[52px]">{greeting}</p>
                  {profile?.company_id && profile.company_name && <p className="text-[17px] text-landing-soft">{profile.company_name}</p>}
                </motion.div>
              ) : !welcome && (
                <motion.p className="text-[15px] text-landing-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.2 }}>
                  {loadingLabel(pathname, language)}
                </motion.p>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
