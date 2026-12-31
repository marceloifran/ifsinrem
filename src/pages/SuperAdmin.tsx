import { useState } from "react";
import { toast } from "sonner";
import { Field, Page, PageHeader, Rise, useTx } from "@/components/app/kit";
import AppLayout from "@/components/AppLayout";
import { SuperAdminPlanManager } from "@/components/SuperAdminPlanManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAllCompaniesOverview } from "@/services/userService";

export default function SuperAdmin() {
  const tx = useTx();
  const [passcode, setPasscode] = useState("");
  // Solo en memoria: al recargar la página se vuelve a pedir.
  const [accessKey, setAccessKey] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = passcode.trim();
    if (!key) return;
    setChecking(true);
    try {
      await getAllCompaniesOverview(key);
      setAccessKey(key);
      setPasscode("");
    } catch (err: any) {
      if (err?.code === "42501") {
        toast.error(tx("Clave de SuperAdmin incorrecta", "Wrong SuperAdmin key"));
      } else {
        console.error("Error checking SuperAdmin key:", err);
        toast.error(tx("No se pudo comprobar la clave. Probá de nuevo.", "The key could not be checked. Try again."));
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <AppLayout>
      <Page>
        {accessKey ? (
          <SuperAdminPlanManager accessKey={accessKey} />
        ) : (
          <>
            <PageHeader title={tx("Portal SuperAdmin", "SuperAdmin portal")} description={tx("Solo lo ve el equipo de ifsinrem.", "Only visible to the ifsinrem team.")} />
            <Rise delay={0.08} className="w-full max-w-[400px]">
              <form onSubmit={handleUnlock} className="flex flex-col gap-5">
                <Field label={tx("Clave de acceso", "Access key")} htmlFor="superadmin-key">
                  <Input id="superadmin-key" type="password" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoFocus />
                </Field>
                <Button type="submit" size="lg" disabled={checking}>{checking ? tx("Comprobando...", "Checking...") : tx("Entrar", "Enter")}</Button>
              </form>
            </Rise>
          </>
        )}
      </Page>
    </AppLayout>
  );
}
