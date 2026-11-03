/**
 * Calendly integration utility for scheduling product demos.
 */
export const CALENDLY_URL = "https://calendly.com/ifsinrem/30min";

export const openCalendly = (e?: any) => {
  if (e && typeof e.preventDefault === "function") {
    e.preventDefault();
  }

  const Calendly = (window as any).Calendly;
  if (Calendly && typeof Calendly.initPopupWidget === "function") {
    Calendly.initPopupWidget({
      url: CALENDLY_URL,
    });
  } else {
    window.open(CALENDLY_URL, "_blank", "noopener,noreferrer");
  }
};

export const initCalendlyInline = (element: HTMLElement | null) => {
  if (!element) return;
  const Calendly = (window as any).Calendly;
  if (Calendly && typeof Calendly.initInlineWidget === "function") {
    Calendly.initInlineWidget({
      url: CALENDLY_URL,
      parentElement: element,
    });
  }
};
