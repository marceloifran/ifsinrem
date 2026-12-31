import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Rise, useDocumentTitle, useTx } from "@/components/app/kit";
import { PublicFrame } from "@/components/app/PublicFrame";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

const NotFound = () => {
  const tx = useTx();
  const location = useLocation();
  const { user } = useAuth();
  useDocumentTitle(tx("Página no encontrada", "Page not found"));

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <PublicFrame>
      <Rise className="my-auto flex flex-col items-start gap-6">
        <p aria-hidden="true" className="text-[clamp(150px,42vw,300px)] font-semibold leading-[.8] tracking-[-0.08em]">404</p>
        <h1 className="text-balance text-[40px] font-semibold leading-[1.02] tracking-[-0.05em] sm:text-[56px]">{tx("Esta página no existe", "This page does not exist")}</h1>
        <p className="max-w-[46ch] text-[17px] text-landing-soft">
          {tx("Puede que el enlace esté mal escrito o que la hayan movido.", "The link may be mistyped or the page may have moved.")}
        </p>
        <Button asChild size="lg">
          <Link to={user ? "/dashboard" : "/"}>{user ? tx("Volver al dashboard", "Back to the dashboard") : tx("Volver al inicio", "Back to home")}</Link>
        </Button>
      </Rise>
    </PublicFrame>
  );
};

export default NotFound;
