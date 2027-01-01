import { useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Recognition = typeof window === "undefined" ? undefined : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

/** Dictado del navegador. Avisa el texto mientras se habla y, al terminar la frase, el texto final. */
export function useDictation({ language, onText, onEnd, onBlocked }: {
  language: string; onText: (text: string) => void; onEnd: (text: string) => void; onBlocked: () => void;
}) {
  const [listening, setListening] = useState(false);
  const recognition = useRef<any>(null);
  const handlers = useRef({ onText, onEnd, onBlocked });
  handlers.current = { onText, onEnd, onBlocked };

  useEffect(() => () => recognition.current?.abort(), []);

  const toggle = () => {
    if (listening) return recognition.current?.stop();
    const session = new Recognition();
    let text = "";
    session.lang = language;
    session.interimResults = true;
    session.onresult = (event: any) => {
      text = Array.from(event.results as any[]).map((result) => result[0].transcript).join("").trim();
      handlers.current.onText(text);
    };
    session.onerror = (event: any) => {
      if (event.error === "aborted") text = "";
      if (event.error === "not-allowed" || event.error === "service-not-allowed") handlers.current.onBlocked();
    };
    session.onend = () => {
      setListening(false);
      if (text) handlers.current.onEnd(text);
    };
    recognition.current = session;
    setListening(true);
    session.start();
  };

  return { supported: Boolean(Recognition), listening, toggle };
}
