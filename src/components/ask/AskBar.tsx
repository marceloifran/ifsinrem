import { useState, type FormEvent } from "react";
import { ArrowUp, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDictation } from "@/hooks/useDictation";
import { cn } from "@/lib/utils";

/** Campo para preguntar, escrito o dictado. Al terminar de hablar, pregunta solo. */
export function AskBar({ onAsk, placeholder, busy = false, autoFocus, className }: {
  onAsk: (question: string) => void; placeholder: string; busy?: boolean; autoFocus?: boolean; className?: string;
}) {
  const tx = useTx();
  const { language } = useLanguage();
  const [text, setText] = useState("");

  const ask = (question: string) => {
    if (busy || !question.trim()) return;
    setText("");
    onAsk(question.trim().slice(0, 500));
  };
  const dictation = useDictation({
    language: language === "en" ? "en-US" : "es-AR",
    onText: setText,
    onEnd: ask,
    onBlocked: () => { toast.error(tx("El navegador no dio permiso para usar el micrófono.", "The browser did not allow the microphone.")); },
  });
  const micLabel = dictation.listening ? tx("Terminar de dictar", "Stop dictating") : tx("Dictar la pregunta", "Dictate the question");

  return (
    <form
      onSubmit={(event: FormEvent) => { event.preventDefault(); ask(text); }}
      className={cn("flex items-center gap-1.5 rounded-2xl border border-landing-edge bg-landing-card p-1.5 pl-5 focus-within:border-landing-ink", className)}
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={500}
        autoFocus={autoFocus}
        enterKeyHint="send"
        aria-label={tx("Tu pregunta", "Your question")}
        placeholder={dictation.listening ? tx("Te escucho", "Listening") : placeholder}
        className="h-11 min-w-0 flex-1 bg-transparent text-[17px] text-landing-ink outline-none placeholder:text-landing-muted"
      />
      {dictation.supported && (
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={micLabel} title={micLabel} aria-pressed={dictation.listening} disabled={busy} onClick={dictation.toggle}>
          {dictation.listening ? <Square className="fill-current" aria-hidden="true" /> : <Mic aria-hidden="true" />}
        </Button>
      )}
      <Button type="submit" size="icon" className="h-11 w-11 shrink-0" aria-label={tx("Preguntar", "Ask")} disabled={busy || !text.trim()}>
        <ArrowUp aria-hidden="true" />
      </Button>
    </form>
  );
}
