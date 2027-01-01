import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Status, useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { eppKeys } from "@/hooks/useEPPData";
import { useInvalidateOperationalData } from "@/hooks/useOperationalData";
import { queryClient } from "@/lib/queryClient";
import { saveAction, type Action, type SavableAction } from "@/services/askService";

type State = "saving" | "saved" | { error: string };

/** Lo que se pidió hacer, listo para confirmar. Nada se guarda hasta tocar el botón. */
export function ProposedActions({ actions }: { actions: Action[] }) {
  const tx = useTx();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const refresh = useInvalidateOperationalData(profile?.company_id ?? undefined);
  const [states, setStates] = useState<Record<number, State>>({});
  const [dismissed, setDismissed] = useState(false);

  const savable = actions.flatMap((action, index) => (action.tipo === "abrir" ? [] : [{ action, index }]));
  const links = actions.flatMap((action) => (action.tipo === "abrir" ? [action] : []));
  const pending = savable.filter(({ index }) => states[index] !== "saved");
  const saving = Object.values(states).includes("saving");
  const delivered = savable.some(({ action, index }) => action.tipo === "entregar" && states[index] === "saved");

  const describe = (action: SavableAction): { title: string; facts: string[] } => {
    const what = `${action.cantidad} × ${action.elemento}`;
    if (action.tipo === "entregar") {
      return {
        title: tx(`Entrega a ${action.operario}`, `Delivery to ${action.operario}`),
        facts: [what, action.stock < action.cantidad
          ? tx(`Hay ${action.stock} en stock: no alcanza para firmarla.`, `${action.stock} in stock: not enough to sign it.`)
          : tx(`Hay ${action.stock} en stock. Baja cuando firma.`, `${action.stock} in stock. It drops on signing.`)],
      };
    }
    if (action.tipo === "ingresar") {
      return { title: tx("Ingreso de stock", "Stock intake"), facts: [what, tx(`El total pasa de ${action.stock} a ${action.stock + action.cantidad}.`, `The total goes from ${action.stock} to ${action.stock + action.cantidad}.`)] };
    }
    return {
      title: tx(`De ${action.origen} a ${action.destino}`, `From ${action.origen} to ${action.destino}`),
      facts: [what, tx(`Sale ahora. En origen quedan ${action.stock - action.cantidad}.`, `Leaves now. ${action.stock - action.cantidad} remain at origin.`)],
    };
  };

  const confirm = async () => {
    if (!user || !profile?.company_id || saving) return;
    for (const { action, index } of pending) {
      setStates((now) => ({ ...now, [index]: "saving" }));
      try {
        await saveAction(action, profile.company_id, user.id);
        setStates((now) => ({ ...now, [index]: "saved" }));
      } catch (error) {
        setStates((now) => ({ ...now, [index]: { error: (error as { message?: string })?.message || tx("No se pudo guardar.", "Could not save.") } }));
      }
    }
    void queryClient.invalidateQueries({ queryKey: eppKeys.all });
    void refresh();
  };

  return (
    <section className="flex flex-col gap-5">
      {savable.length > 0 && !dismissed && (
        <>
          <ul className="border-t border-landing-line">
            {savable.map(({ action, index }) => {
              const { title, facts } = describe(action);
              const state = states[index];
              return (
                <li key={index} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-landing-line py-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-[19px] font-medium tracking-[-0.02em]">{title}</span>
                    <span className="text-[15px] text-landing-soft">{facts.join(". ")}</span>
                    {typeof state === "object" && <span role="alert" className="text-[15px] text-landing-warn">{state.error}</span>}
                  </div>
                  {state === "saved" && (action.tipo === "entregar"
                    ? <Status kind="wait">{tx("Falta la firma", "Needs signature")}</Status>
                    : <Status kind="ok">{tx("Guardado", "Saved")}</Status>)}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2.5">
            {pending.length > 0 && (
              <>
                <Button onClick={confirm} disabled={saving}>{saving ? tx("Guardando", "Saving") : tx("Confirmar y guardar", "Confirm and save")}</Button>
                <Button variant="outline" onClick={() => setDismissed(true)} disabled={saving}>{tx("No hacerlo", "Don't do it")}</Button>
              </>
            )}
            {delivered && <Button variant={pending.length ? "outline" : "default"} onClick={() => navigate("/dashboard")}>{tx("Ir a firmar", "Go to sign")}</Button>}
          </div>
        </>
      )}
      {dismissed && <p className="text-landing-soft">{tx("No se guardó nada.", "Nothing was saved.")}</p>}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {links.map((action) => (
            <Button key={action.ruta} variant="outline" asChild>
              <Link to={action.ruta}>{tx("Abrir", "Open")} {action.pantalla.replace("recepcion", "recepción").replace("configuracion", "configuración")}</Link>
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
