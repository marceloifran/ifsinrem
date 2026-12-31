import { useNavigate, useSearchParams } from "react-router-dom";
import { Rise, Status, useDocumentTitle, useTx } from "@/components/app/kit";
import { PublicFrame } from "@/components/app/PublicFrame";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

const PLAN_NAMES: Record<string, string> = {
  starter: "Starter",
  pro: "Professional",
  professional: "Professional",
  estudio: "Enterprise",
  enterprise: "Enterprise",
};

const Welcome = () => {
  const tx = useTx();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const plan = PLAN_NAMES[params.get("plan") || ""];
  useDocumentTitle(tx("Bienvenida", "Welcome"));

  return (
    <PublicFrame className="max-w-[820px]">
      <Rise className="my-auto flex flex-col items-start gap-6">
        <Status kind="ok" className="text-[17px]">{tx("Suscripción confirmada", "Subscription confirmed")}</Status>
        <h1 className="text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.05em] sm:text-[72px]">
          {plan ? tx(`Tu plan ${plan} ya está activo`, `Your ${plan} plan is active`) : tx("Tu plan ya está activo", "Your plan is active")}
        </h1>
        <p className="max-w-[46ch] text-lg text-landing-soft">
          {tx(
            "Empezá por cargar una sede y tus primeros operarios. Después ya podés registrar una entrega.",
            "Start by adding a site and your first workers. Then you can record a delivery.",
          )}
        </p>
        <Button size="lg" onClick={() => navigate(user ? "/dashboard" : "/auth")}>{user ? tx("Ir al dashboard", "Go to the dashboard") : tx("Ingresar", "Sign in")}</Button>
      </Rise>
      <p className="text-sm text-landing-muted">
        {tx("Si todavía no ves tu plan, puede demorar hasta 24 horas hábiles. Escribinos a ", "If you do not see your plan yet, it can take up to one business day. Write to ")}
        <a href="mailto:soporte@ifsinrem.com" className="underline underline-offset-4 hover:text-landing-ink">soporte@ifsinrem.com</a>.
      </p>
    </PublicFrame>
  );
};

export default Welcome;
