import { useState, useEffect } from "react";
import { Mail, Plus, Snowflake, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Loading } from "@/components/app/Loading";
import { Bar, EmptyState, Field, IconButton, PageHeader, Rise, Status, useTx } from "@/components/app/kit";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InvitationResult, type CreatedInvitation } from "@/components/InvitationResult";
import { useAuth } from "@/contexts/AuthContext";
import {
  getAllCompaniesOverview,
  updateCompanyPlanAndLimits,
  updateCompanyStatus,
  createCompany,
  inviteCompanyAdmin,
  sendInvitationEmail,
  deleteCompany,
  getPlanMaxUsers,
  type CompanyPlanOverview,
} from "@/services/userService";

export function SuperAdminPlanManager({ accessKey }: { accessKey: string }) {
  const tx = useTx();
  const { refreshProfile } = useAuth();
  const [companyToDelete, setCompanyToDelete] = useState<CompanyPlanOverview | null>(null);
  const [companies, setCompanies] = useState<CompanyPlanOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [freezingId, setFreezingId] = useState<string | null>(null);

  // Editable local state per company
  const [plans, setPlans] = useState<Record<string, 'starter' | 'professional' | 'enterprise'>>({});

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [newCompanyCuit, setNewCompanyCuit] = useState("");
  const [newCompanyPlan, setNewCompanyPlan] = useState<'starter' | 'professional' | 'enterprise'>('starter');
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);

  const [companyToInvite, setCompanyToInvite] = useState<CompanyPlanOverview | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [reinvited, setReinvited] = useState<CreatedInvitation | null>(null);

  useEffect(() => {
    loadCompanies();
  }, []);

  const loadCompanies = async () => {
    try {
      const data = await getAllCompaniesOverview(accessKey);
      setCompanies(data);

      const initialPlans: Record<string, 'starter' | 'professional' | 'enterprise'> = {};
      data.forEach((c) => {
        initialPlans[c.id] = c.plan;
      });

      setPlans(initialPlans);
    } catch (err: any) {
      console.error("Error loading companies overview:", err);
      toast.error("Error al cargar las empresas");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (companyId: string) => {
    const selectedPlan = plans[companyId] || 'starter';
    const newMaxUsers = getPlanMaxUsers(selectedPlan);

    setSavingId(companyId);
    try {
      await updateCompanyPlanAndLimits(accessKey, companyId, selectedPlan);
      setCompanies((prev) =>
        prev.map((c) =>
          c.id === companyId ? { ...c, plan: selectedPlan, max_users: newMaxUsers } : c
        )
      );
      toast.success(`Plan de la empresa actualizado a ${selectedPlan.toUpperCase()}`);
      await refreshProfile();
      await loadCompanies();
    } catch (err: any) {
      console.error("Error updating plan:", err);
      toast.error(err.message || "Error al actualizar el plan de la empresa");
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleFreeze = async (company: CompanyPlanOverview) => {
    const newStatus = company.status === 'frozen' ? 'active' : 'frozen';
    setFreezingId(company.id);
    try {
      await updateCompanyStatus(accessKey, company.id, newStatus);
      toast.success(newStatus === 'frozen' ? `Empresa "${company.name}" congelada` : `Empresa "${company.name}" reactivada`);
      await refreshProfile();
      await loadCompanies();
    } catch (err: any) {
      console.error("Error updating company status:", err);
      toast.error("Error al cambiar el estado de la empresa");
    } finally {
      setFreezingId(null);
    }
  };

  const handleDeleteCompany = async (company: CompanyPlanOverview) => {
    setDeletingId(company.id);
    try {
      await deleteCompany(accessKey, company.id);
      toast.success(`Empresa "${company.name}" eliminada correctamente`);
      await refreshProfile();
      await loadCompanies();
    } catch (err: any) {
      console.error("Error deleting company:", err);
      toast.error(err.message || "Error al eliminar la empresa");
    } finally {
      setDeletingId(null);
    }
  };

  const closeCreateDialog = () => {
    setCreateDialogOpen(false);
    setCreated(null);
    setNewCompanyName("");
    setNewCompanyCuit("");
    setNewCompanyPlan("starter");
    setNewAdminEmail("");
  };

  const handleCreateCompanySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const email = newAdminEmail.trim().toLowerCase();
      const { invite_token } = await createCompany(accessKey, {
        name: newCompanyName.trim(),
        cuit: newCompanyCuit.trim(),
        plan: newCompanyPlan,
        adminEmail: email,
      });
      setCreated({ email, token: invite_token, emailError: await sendInvitationEmail(invite_token) });
      await loadCompanies();
    } catch (err: any) {
      console.error("Error creating company:", err);
      toast.error(err.message || "Error al crear la empresa");
    } finally {
      setIsCreating(false);
    }
  };

  const openInviteDialog = (company: CompanyPlanOverview) => {
    setInviteEmail(company.pending_admin?.email ?? "");
    setCompanyToInvite(company);
  };

  const closeInviteDialog = () => {
    setCompanyToInvite(null);
    setReinvited(null);
  };

  const handleInviteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsInviting(true);
    try {
      const email = inviteEmail.trim().toLowerCase();
      const pending = companyToInvite!.pending_admin;
      // Mismo correo: se reenvía el enlace que ya tiene, sin anularlo
      const token = pending?.email.toLowerCase() === email ? pending.token : await inviteCompanyAdmin(accessKey, companyToInvite!.id, email);
      setReinvited({ email, token, emailError: await sendInvitationEmail(token) });
      await loadCompanies();
    } catch (err: any) {
      console.error("Error inviting company admin:", err);
      toast.error(err.message || "Error al crear la invitación");
    } finally {
      setIsInviting(false);
    }
  };

  const planName = { starter: "Starter", professional: "Professional", enterprise: "Enterprise" };
  const planOptions = (Object.keys(planName) as (keyof typeof planName)[]).map((plan) => {
    const limit = getPlanMaxUsers(plan);
    return (
      <SelectItem key={plan} value={plan}>
        {planName[plan]} ({limit === -1 ? tx("sin límite", "unlimited") : tx(`hasta ${limit} usuarios`, `up to ${limit} users`)})
      </SelectItem>
    );
  });

  if (loading) return <Loading className="min-h-[60vh]" />;

  return (
    <>
      <PageHeader
        title={tx("Empresas", "Companies")}
        description={tx("Planes, límites de usuarios y estado de cada cuenta. Solo lo ve el equipo de ifsinrem.", "Plans, user limits and account status. Only visible to the ifsinrem team.")}
        actions={
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus aria-hidden="true" />
            {tx("Nueva empresa", "New company")}
          </Button>
        }
      />

      {companies.length === 0 ? (
        <EmptyState title={tx("Todavía no hay empresas", "No companies yet")} />
      ) : (
        <Rise delay={0.08}>
          <ul className="border-t border-landing-line">
            {companies.map((company) => {
              const currentPlan = plans[company.id] || company.plan;
              const unlimited = company.max_users === -1;
              const busy = savingId === company.id || freezingId === company.id || deletingId === company.id;
              const frozen = company.status === "frozen";
              return (
                <li key={company.id} className="grid items-center gap-x-8 gap-y-4 border-b border-landing-line py-5 md:grid-cols-2 xl:grid-cols-[minmax(0,4fr)_minmax(0,3fr)_minmax(0,5fr)_auto]">
                  <div className="flex min-w-0 flex-col items-start gap-1">
                    <span className="break-words text-[19px] font-semibold tracking-[-0.025em]">{company.name}</span>
                    {company.cuit && <span className="text-sm text-landing-muted">CUIT {company.cuit}</span>}
                    {frozen && (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-landing-warn">
                        <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx("Congelada", "Frozen")}
                      </span>
                    )}
                    {company.has_admin === false && (
                      <div className="mt-1 flex flex-col items-start gap-2">
                        <Status kind="wait" className="whitespace-normal break-words">
                          {company.pending_admin
                            ? tx(`Falta que ${company.pending_admin.email} cree su cuenta`, `Waiting for ${company.pending_admin.email} to sign up`)
                            : tx("Sin administrador", "No administrator")}
                        </Status>
                        <Button type="button" size="sm" variant="outline" onClick={() => openInviteDialog(company)}>
                          <Mail aria-hidden="true" />
                          {company.pending_admin ? tx("Reenviar o corregir", "Resend or correct") : tx("Invitar administrador", "Invite administrator")}
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="flex max-w-[220px] flex-col gap-2 text-[15px]">
                    <span>
                      {unlimited
                        ? tx(`${company.user_count} usuarios, sin límite`, `${company.user_count} users, unlimited`)
                        : tx(`${company.user_count} de ${company.max_users} usuarios`, `${company.user_count} of ${company.max_users} users`)}
                    </span>
                    {!unlimited && <Bar className="h-1.5" value={(company.user_count / company.max_users) * 100} tone={company.user_count > company.max_users ? "warn" : "ink"} />}
                  </div>
                  <div className="flex min-w-0 flex-wrap gap-2">
                    <Select
                      value={currentPlan}
                      disabled={busy}
                      onValueChange={(plan: "starter" | "professional" | "enterprise") => setPlans((prev) => ({ ...prev, [company.id]: plan }))}
                    >
                      <SelectTrigger aria-label={tx(`Plan de ${company.name}`, `Plan for ${company.name}`)} className="min-w-0 flex-[1_1_200px]"><SelectValue /></SelectTrigger>
                      <SelectContent>{planOptions}</SelectContent>
                    </Select>
                    {currentPlan !== company.plan && (
                      <Button type="button" disabled={busy} onClick={() => handleSave(company.id)}>{savingId === company.id ? tx("Guardando...", "Saving...") : tx("Guardar plan", "Save plan")}</Button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 md:justify-end">
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => handleToggleFreeze(company)}>
                      {frozen ? tx("Reactivar", "Reactivate") : tx("Congelar", "Freeze")}
                    </Button>
                    <IconButton label={tx(`Eliminar ${company.name}`, `Delete ${company.name}`)} icon={Trash2} disabled={busy} onClick={() => setCompanyToDelete(company)} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Rise>
      )}

      <AlertDialog open={!!companyToDelete} onOpenChange={(open) => !open && setCompanyToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">{tx(`¿Eliminar ${companyToDelete?.name}?`, `Delete ${companyToDelete?.name}?`)}</AlertDialogTitle>
            <AlertDialogDescription>
              {tx("Se borra la empresa con sus usuarios, operarios y entregas. No se puede deshacer.", "The company is deleted with its users, workers and deliveries. This cannot be undone.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("Cancelar", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-landing-warn text-landing-paper hover:bg-landing-warn/85" onClick={() => companyToDelete && handleDeleteCompany(companyToDelete)}>
              {tx("Eliminar empresa", "Delete company")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!companyToInvite} onOpenChange={(open) => !open && closeInviteDialog()}>
        <DialogContent className="max-w-[580px]">
          {reinvited ? (
            <InvitationResult invitation={reinvited} onClose={closeInviteDialog} />
          ) : (
          <form onSubmit={handleInviteAdmin} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle className="break-words">{tx(`Administrador de ${companyToInvite?.name}`, `Administrator of ${companyToInvite?.name}`)}</DialogTitle>
              <DialogDescription>
                {companyToInvite?.pending_admin
                  ? tx("Con el mismo correo se reenvía la invitación. Si lo cambiás, el enlace anterior deja de servir.", "The same email resends the invitation. If you change it, the previous link stops working.")
                  : tx("Le mandamos un correo para que cree su cuenta.", "We email them a link to create their account.")}
              </DialogDescription>
            </DialogHeader>
            <Field label="Email" htmlFor="i-email">
              <Input id="i-email" type="email" required autoComplete="off" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeInviteDialog}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit" disabled={isInviting}>{isInviting ? tx("Enviando...", "Sending...") : tx("Enviar invitación", "Send invitation")}</Button>
            </DialogFooter>
          </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={createDialogOpen} onOpenChange={(open) => (open ? setCreateDialogOpen(true) : closeCreateDialog())}>
        <DialogContent className="max-w-[660px]">
          {created ? (
            <InvitationResult invitation={created} onClose={closeCreateDialog} />
          ) : (
          <form onSubmit={handleCreateCompanySubmit} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{tx("Nueva empresa", "New company")}</DialogTitle>
              <DialogDescription>{tx("El administrador recibe un correo, elige su contraseña y después invita a su equipo.", "The administrator gets an email, chooses a password and then invites the team.")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field className="sm:col-span-2" label={tx("Razón social", "Company name")} htmlFor="c-name">
                <Input id="c-name" required placeholder={tx("Ej: Constructora del Norte S.A.", "e.g. Northern Builders Inc.")} value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} />
              </Field>
              <Field label={tx("CUIT (opcional)", "Tax ID (optional)")} htmlFor="c-cuit">
                <Input id="c-cuit" placeholder="30-71234567-8" value={newCompanyCuit} onChange={(e) => setNewCompanyCuit(e.target.value)} />
              </Field>
              <Field label="Plan" htmlFor="c-plan">
                <Select value={newCompanyPlan} onValueChange={(plan: "starter" | "professional" | "enterprise") => setNewCompanyPlan(plan)}>
                  <SelectTrigger id="c-plan"><SelectValue /></SelectTrigger>
                  <SelectContent>{planOptions}</SelectContent>
                </Select>
              </Field>
              <Field className="sm:col-span-2" label={tx("Email del administrador", "Administrator email")} htmlFor="c-email">
                <Input id="c-email" type="email" required autoComplete="off" placeholder={tx("admin@empresa.com", "admin@company.com")} value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} />
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeCreateDialog}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit" disabled={isCreating}>{isCreating ? tx("Creando...", "Creating...") : tx("Crear e invitar", "Create and invite")}</Button>
            </DialogFooter>
          </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
