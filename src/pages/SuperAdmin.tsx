import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Field, Page, PageHeader, Rise, useTx } from "@/components/app/kit";
import AppLayout from "@/components/AppLayout";
import { SuperAdminPlanManager } from "@/components/SuperAdminPlanManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function SuperAdmin() {
  const tx = useTx();
  const [passcode, setPasscode] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Check if session previously unlocked superadmin mode
  useEffect(() => {
    const isUnlocked = sessionStorage.getItem("superadmin_unlocked") === "true";
    if (isUnlocked) {
      setIsAuthenticated(true);
    }
  }, []);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.trim() === "Mmis4415v") {
      setIsAuthenticated(true);
      sessionStorage.setItem("superadmin_unlocked", "true");
      toast.success("Modo SuperAdmin Activado");
    } else {
      toast.error("Clave de SuperAdmin incorrecta");
    }
  };

  return (
    <AppLayout>
      <Page>
        {isAuthenticated ? (
          <SuperAdminPlanManager />
        ) : (
          <>
            <PageHeader title={tx("Portal SuperAdmin", "SuperAdmin portal")} description={tx("Solo lo ve el equipo de ifsinrem.", "Only visible to the ifsinrem team.")} />
            <Rise delay={0.08} className="w-full max-w-[400px]">
              <form onSubmit={handleUnlock} className="flex flex-col gap-5">
                <Field label={tx("Clave de acceso", "Access key")} htmlFor="superadmin-key">
                  <Input id="superadmin-key" type="password" autoComplete="off" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoFocus />
                </Field>
                <Button type="submit" size="lg">{tx("Entrar", "Enter")}</Button>
              </form>
            </Rise>
          </>
        )}
      </Page>
    </AppLayout>
  );
}
