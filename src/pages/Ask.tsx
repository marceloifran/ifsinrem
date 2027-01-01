import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnswerTable } from "@/components/ask/AnswerTable";
import { AskBar } from "@/components/ask/AskBar";
import { ProposedActions } from "@/components/ask/ProposedActions";
import AppLayout from "@/components/AppLayout";
import { Page, PageHeader, useDocumentTitle, useTx } from "@/components/app/kit";
import { Loading } from "@/components/app/Loading";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEmployees, useEPPItems } from "@/hooks/useEPPData";
import { useOperationalLocations } from "@/hooks/useOperationalData";
import { askQuestion, AskFailure, type Answer, type Turn } from "@/services/askService";
import { checkRolePermission } from "@/services/permissionService";

type View =
  | { step: "start" }
  | { step: "asking"; question: string }
  | { step: "answer"; question: string; answer: Answer }
  | { step: "failed"; question: string; code: string };

/** Ejemplos con los datos de la empresa: nombres que existen y módulos que el usuario puede ver. */
function useSuggestions() {
  const tx = useTx();
  const { profile, isAdmin } = useAuth();
  const companyId = profile?.company_id ?? undefined;
  const employees = useEmployees(companyId);
  const items = useEPPItems(companyId);
  const locations = useOperationalLocations(companyId);

  const can = (permission: Parameters<typeof checkRolePermission>[1]) => checkRolePermission(profile?.role || (isAdmin ? "admin" : undefined), permission, companyId);
  const item = items.data?.find((i) => i.status !== "inactivo")?.name;
  const worker = employees.data?.find((e) => e.status === "activo")?.name;
  const site = locations.data?.find((l) => l.status === "activo")?.name;
  const suggestions = [
    can("view_operarios") && item && tx(`¿Quién no recibió ${item} en los últimos seis meses?`, `Who has not received ${item} in the last six months?`),
    can("view_operarios") && tx("¿Qué entregas faltan firmar y hace cuánto?", "Which deliveries are unsigned, and for how long?"),
    can("view_inventario") && site && tx(`¿Qué hay que reponer en ${site}?`, `What needs restocking at ${site}?`),
    can("view_transfers") && tx("¿Qué envíos llegaron con diferencias este año?", "Which transfers arrived with differences this year?"),
    can("view_operarios") && item && worker && tx(`Entregale 1 ${item} a ${worker}`, `Deliver 1 ${item} to ${worker}`),
  ].filter((text): text is string => Boolean(text));
  return { suggestions, loading: employees.isLoading || items.isLoading || locations.isLoading };
}

const QuestionList = ({ questions, onAsk }: { questions: string[]; onAsk: (question: string) => void }) => (
  <ul className="border-t border-landing-line">
    {questions.map((question) => (
      <li key={question} className="border-b border-landing-line">
        <button type="button" onClick={() => onAsk(question)} className="min-h-[58px] w-full rounded-md py-3.5 text-left text-[19px] font-medium leading-snug tracking-[-0.02em] transition-colors hover:text-landing-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-landing-ink">
          {question}
        </button>
      </li>
    ))}
  </ul>
);

export default function Ask() {
  const tx = useTx();
  const { language } = useLanguage();
  const { isLoading: authLoading } = useAuth();
  const { suggestions, loading } = useSuggestions();
  const location = useLocation();
  const navigate = useNavigate();
  const [view, setView] = useState<View>({ step: "start" });
  const history = useRef<Turn[]>([]);
  const request = useRef(0);
  useDocumentTitle(tx("Preguntar", "Ask"));

  const ask = useCallback(async (question: string) => {
    const id = ++request.current;
    setView({ step: "asking", question });
    window.scrollTo({ top: 0 });
    try {
      const answer = await askQuestion(question, history.current.slice(-6), language);
      if (id !== request.current) return;
      history.current.push({ pregunta: question, memoria: answer.memoria });
      setView({ step: "answer", question, answer });
    } catch (error) {
      if (id === request.current) setView({ step: "failed", question, code: error instanceof AskFailure ? error.code : "unavailable" });
    }
  }, [language]);

  // Pregunta escrita en la barra del dashboard
  const fromDashboard = (location.state as { pregunta?: string } | null)?.pregunta;
  useEffect(() => {
    if (!fromDashboard) return;
    navigate(location.pathname, { replace: true, state: null });
    void ask(fromDashboard);
  }, [fromDashboard, navigate, location.pathname, ask]);
  // Al salir, una respuesta que llega tarde ya no cambia nada
  useEffect(() => () => { request.current++; }, []);

  const restart = () => {
    request.current++;
    history.current = [];
    setView({ step: "start" });
  };

  const failures: Record<string, string> = {
    offline: tx("No hay conexión. Revisá internet y probá de nuevo.", "You are offline. Check your connection and try again."),
    session: tx("Tu sesión venció. Volvé a ingresar y preguntá de nuevo.", "Your session expired. Sign in and ask again."),
    not_configured: tx("La clave de la IA no está cargada o no funciona. Avisale a quien administra el sistema.", "The AI key is missing or not working. Tell your system administrator."),
    busy: tx("Hay muchas preguntas a la vez. Esperá un minuto y probá de nuevo.", "Too many questions at once. Wait a minute and try again."),
    no_answer: tx("No llegué a una respuesta segura. Probá con una pregunta más concreta: qué elemento, qué sede o qué fechas.", "I could not reach a reliable answer. Try a more specific question: which item, site or dates."),
    refused: tx("No puedo contestar esa pregunta. Probá con otra sobre entregas, stock o transferencias.", "I can't answer that question. Try another about deliveries, stock or transfers."),
  };

  return (
    <AppLayout>
      <Page loading={authLoading || loading} className="max-w-[1000px]">
        {view.step === "start" && (
          <>
            <PageHeader
              title={tx("Preguntale al sistema", "Ask the system")}
              description={tx("Escribí o dictá lo que necesitás saber, con tus palabras. Estos son solo ejemplos.", "Type or dictate what you need to know, in your own words. These are just examples.")}
            />
            <QuestionList questions={suggestions} onAsk={ask} />
          </>
        )}

        {view.step !== "start" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-[17px] text-landing-muted">{tx("Preguntaste:", "You asked:")} {view.question}</p>
            <Button variant="outline" size="sm" onClick={restart}>{tx("Empezar de nuevo", "Start over")}</Button>
          </div>
        )}

        <div aria-live="polite" className="contents">
          {view.step === "asking" && (
            <div className="flex flex-col items-center gap-2 pb-10">
              <Loading className="min-h-[34vh] w-full" />
              <p className="text-landing-soft">{tx("Buscando en tus datos", "Searching your data")}</p>
            </div>
          )}

          {view.step === "failed" && (
            <div className="flex flex-col items-start gap-5">
              <p className="max-w-[30ch] text-balance text-[28px] font-semibold leading-tight tracking-[-0.04em]">{failures[view.code] ?? tx("No se pudo contestar. Probá de nuevo en un momento.", "Could not answer. Try again in a moment.")}</p>
              <Button onClick={() => ask(view.question)}>{tx("Probar de nuevo", "Try again")}</Button>
            </div>
          )}

          {view.step === "answer" && (
            <div key={request.current} className="flex flex-col gap-8">
              <div className="flex flex-col gap-3">
                <h1 className="max-w-[24ch] text-balance text-[32px] font-semibold leading-[1.08] tracking-[-0.045em] md:text-[42px]">{view.answer.titulo}</h1>
                {view.answer.detalle && <p className="max-w-[62ch] text-[17px] leading-normal text-landing-soft">{view.answer.detalle}</p>}
              </div>
              {view.answer.opciones.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {view.answer.opciones.map((option) => <Button key={option} variant="outline" className="h-auto min-h-11 whitespace-normal py-2.5 text-left leading-snug" onClick={() => ask(option)}>{option}</Button>)}
                </div>
              )}
              {view.answer.acciones.length > 0 && <ProposedActions actions={view.answer.acciones} />}
              {view.answer.tablas.map((table, index) => <AnswerTable key={index} table={table} />)}
              {view.answer.siguientes.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h2 className="text-sm text-landing-muted">{tx("También podés preguntar", "You can also ask")}</h2>
                  <QuestionList questions={view.answer.siguientes} onAsk={ask} />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="sticky bottom-[68px] z-20 -mx-4 mt-auto flex flex-col gap-2.5 bg-landing-paper px-4 pb-3 pt-3 md:bottom-0 md:pb-6">
          <AskBar
            onAsk={ask}
            busy={view.step === "asking"}
            placeholder={view.step === "answer" ? tx("Seguí preguntando sobre esto", "Ask a follow-up") : tx("Preguntá lo que necesites", "Ask anything")}
          />
          <p className="text-[13px] text-landing-muted">{tx("Ve lo mismo que tu usuario. No recibe firmas ni DNI, y no guarda nada sin tu confirmación.", "It sees what your user sees. It gets no signatures or ID numbers, and saves nothing without your confirmation.")}</p>
        </div>
      </Page>
    </AppLayout>
  );
}
