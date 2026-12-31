import { useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> };
};

const systemPrefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

/** Usa la misma preferencia ("theme") que la app. Sin elección guardada, sigue al sistema. */
export function ThemeToggle({ toDark, toLight }: { toDark: string; toLight: string }) {
  const reduceMotion = useReducedMotion();
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("theme");
    return saved ? saved === "dark" : systemPrefersDark();
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    window.dispatchEvent(new CustomEvent("theme-changed", { detail: dark ? "dark" : "light" }));
  }, [dark]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => !localStorage.getItem("theme") && setDark(media.matches);
    media.addEventListener("change", followSystem);
    return () => media.removeEventListener("change", followSystem);
  }, []);

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const next = !dark;
    const root = document.documentElement;
    const apply = () => {
      flushSync(() => setDark(next));
      root.classList.toggle("dark", next);
    };
    localStorage.setItem("theme", next ? "dark" : "light");

    const page = document as ViewTransitionDocument;
    if (!page.startViewTransition || reduceMotion) {
      apply();
      return;
    }
    const button = event.currentTarget.getBoundingClientRect();
    const x = button.left + button.width / 2;
    const y = button.top + button.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add("theme-reveal");
    const transition = page.startViewTransition(apply);
    transition.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(.16,1,.3,1)", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => undefined); // la transición puede cancelarse si se toca dos veces seguidas
    transition.finished.finally(() => root.classList.remove("theme-reveal"));
  };

  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label={dark ? toLight : toDark}
      onClick={toggle}
      className="grid h-11 w-11 place-items-center rounded-xl transition-colors hover:bg-landing-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-ink"
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  );
}
