import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Copy, Mail, Minus, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, LoadingRows, Page, PageHeader, Rise, SearchField, SectionTitle, Stage, TwoLines, useRoleLabel, useTx } from "@/components/app/kit";
import AppLayout from "@/components/AppLayout";
import InviteUserDialog from "@/components/InviteUserDialog";
import { RolePermissionsManager } from "@/components/RolePermissionsManager";
import UserTable from "@/components/UserTable";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissionLabel } from "@/hooks/usePermissionLabel";
import { useUsers, usePendingInvitations, useInvalidateUserCache } from "@/hooks/useUsersData";
import { checkRolePermission, getCompanyPermissions, PERMISSION_DEFINITIONS } from "@/services/permissionService";
import { copyInvitation } from "@/lib/copyInvitation";
import { deleteInvitation, invitationLink, sendInvitationEmail, type PendingInvitation } from "@/services/userService";

const UserManagement = () => {
    const navigate = useNavigate();
    const { user, profile, isAdmin, isLoading: authLoading } = useAuth();
    const tx = useTx();
    const roleLabel = useRoleLabel();
    const permissionLabel = usePermissionLabel();
    
    // React Query cached hooks
    const { data: users = [], isLoading: loadingUsers } = useUsers();
    const { data: pendingInvitations = [], isLoading: loadingInvs } = usePendingInvitations();
    const invalidateUserCache = useInvalidateUserCache();

    const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
    const [permissionsVersion, setPermissionsVersion] = useState(0);
    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState<string>("all");

    const isLoading = loadingUsers || loadingInvs;
    const userRole = profile?.role || (isAdmin ? "admin" : "operativo");
    const canAccessUsers = isAdmin || checkRolePermission(userRole, "manage_users_roles", profile?.company_id);

    useEffect(() => {
        if (!authLoading && !user) {
            navigate('/auth');
            return;
        }
        if (!authLoading && user && !canAccessUsers) {
            toast.error("Solo los administradores pueden acceder a esta página");
            navigate('/dashboard');
        }
    }, [user, authLoading, isAdmin, canAccessUsers, profile, navigate]);

    const filteredUsers = useMemo(() => {
        return users.filter(u => {
            const matchesSearch =
                u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                u.email.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesRole = roleFilter === "all" || u.role === roleFilter;
            return matchesSearch && matchesRole;
        });
    }, [users, searchTerm, roleFilter]);

    const [invToCancel, setInvToCancel] = useState<PendingInvitation | null>(null);

    const [resending, setResending] = useState<string | null>(null);

    const handleResend = async (inv: PendingInvitation) => {
        setResending(inv.token);
        const emailError = await sendInvitationEmail(inv.token);
        setResending(null);
        if (emailError) toast.error(emailError);
        else toast.success(`Le mandamos el correo a ${inv.email}.`);
    };

    const handleConfirmCancelInv = async () => {
        if (!invToCancel) return;
        try {
            await deleteInvitation(invToCancel.token);
            toast.success("Invitación cancelada con éxito");
            invalidateUserCache();
        } catch (error) {
            console.error('Error canceling invitation:', error);
            toast.error("Error al cancelar la invitación");
        } finally {
            setInvToCancel(null);
        }
    };


  useEffect(() => {
    const refresh = () => setPermissionsVersion((version) => version + 1);
    window.addEventListener("permissions-updated", refresh);
    return () => window.removeEventListener("permissions-updated", refresh);
  }, []);
  const permissions = useMemo(
    () => getCompanyPermissions(profile?.company_id),
    // La versión cambia cuando se guardan los permisos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile?.company_id, permissionsVersion],
  );

  if (!authLoading && (!user || !canAccessUsers)) return null;

  const roleColumns = [
    { key: "owner", label: roleLabel("owner") },
    { key: "admin", label: roleLabel("admin") },
    { key: "responsable", label: roleLabel("responsable") },
    { key: "operativo", label: roleLabel("operativo") },
  ];

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={
            authLoading || isLoading || users.length === 0
              ? tx("Usuarios y permisos", "Users and permissions")
              : users.length === 1
                ? tx("1 persona con acceso", "1 person with access")
                : tx(`${users.length} personas con acceso`, `${users.length} people with access`)
          }
          description={tx("Quién entra al sistema y qué puede hacer cada rol.", "Who gets into the system and what each role can do.")}
          actions={
            <>
              {isAdmin && (
                <Button variant="outline" onClick={() => setIsPermissionsOpen(true)}>
                  <SlidersHorizontal aria-hidden="true" />
                  {tx("Editar permisos", "Edit permissions")}
                </Button>
              )}
              <InviteUserDialog onUserInvited={invalidateUserCache} />
            </>
          }
        />

        <Rise delay={0.08} className="flex flex-col gap-7">
          <div className="flex flex-wrap gap-3">
            <SearchField value={searchTerm} onChange={setSearchTerm} placeholder={tx("Buscar por nombre o email", "Search by name or email")} />
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger aria-label={tx("Filtrar por rol", "Filter by role")} className="w-full sm:w-[220px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tx("Todos los roles", "All roles")}</SelectItem>
                {roleColumns.map(({ key, label }) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {authLoading || isLoading ? (
            <LoadingRows />
          ) : filteredUsers.length === 0 ? (
            <EmptyState
              title={tx("Nadie coincide con la búsqueda", "No one matches the search")}
              action={<Button variant="outline" onClick={() => { setSearchTerm(""); setRoleFilter("all"); }}>{tx("Ver todos", "Show everyone")}</Button>}
            />
          ) : (
            <UserTable users={filteredUsers} onRoleChanged={invalidateUserCache} />
          )}
        </Rise>

        {pendingInvitations.length > 0 && (
          <section>
            <SectionTitle>{tx("Invitaciones pendientes", "Pending invitations")}</SectionTitle>
            <ul className="border-t border-landing-line">
              {pendingInvitations.map((inv) => (
                <li key={inv.token} className="flex flex-wrap items-center justify-between gap-4 border-b border-landing-line py-3">
                  <TwoLines className="break-words" title={inv.email} sub={roleLabel(inv.role)} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={resending === inv.token} onClick={() => handleResend(inv)}><Mail aria-hidden="true" />{resending === inv.token ? tx("Enviando...", "Sending...") : tx("Reenviar correo", "Resend email")}</Button>
                    <Button size="sm" variant="outline" onClick={() => copyInvitation(invitationLink(inv.token))}><Copy aria-hidden="true" />{tx("Copiar enlace", "Copy link")}</Button>
                    <Button size="sm" variant="outline" onClick={() => setInvToCancel(inv)}>{tx("Cancelar invitación", "Cancel invitation")}</Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Stage>
          <SectionTitle>{tx("Qué puede hacer cada rol", "What each role can do")}</SectionTitle>
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead><span className="sr-only">{tx("Permiso", "Permission")}</span></TableHead>
                {roleColumns.map(({ key, label }) => <TableHead key={key} className="text-center">{label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {PERMISSION_DEFINITIONS.map(({ key: permission }) => (
                <TableRow key={permission}>
                  <TableCell className="py-3">{permissionLabel(permission)}</TableCell>
                  {roleColumns.map(({ key: role }) => {
                    const allowed = role === "owner" || role === "admin" || Boolean(permissions[role]?.[permission]);
                    return (
                      <TableCell key={role} className="py-3">
                        {allowed ? (
                          <Check className="mx-auto h-[18px] w-[18px]" strokeWidth={2.25} role="img" aria-label={tx("Sí", "Yes")} />
                        ) : (
                          <Minus className="mx-auto h-[18px] w-[18px] text-landing-muted" role="img" aria-label="No" />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stage>
      </Page>

      <RolePermissionsManager companyId={profile?.company_id || ""} open={isPermissionsOpen} onOpenChange={setIsPermissionsOpen} />

      <AlertDialog open={!!invToCancel} onOpenChange={(open) => !open && setInvToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx("¿Cancelar esta invitación?", "Cancel this invitation?")}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {tx(`${invToCancel?.email} ya no va a poder crear su cuenta con ella.`, `${invToCancel?.email} will no longer be able to create an account with it.`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("Volver", "Go back")}</AlertDialogCancel>
            <AlertDialogAction className="bg-landing-warn text-landing-paper hover:bg-landing-warn/85" onClick={handleConfirmCancelInv}>{tx("Cancelar invitación", "Cancel invitation")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default UserManagement;
