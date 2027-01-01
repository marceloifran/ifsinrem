import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Field, useTx } from "@/components/app/kit";
import { InvitationResult, type CreatedInvitation } from "@/components/InvitationResult";
import { RoleChoice } from "@/components/RoleChoice";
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
import { inviteUser, sendInvitationEmail, type AppRole } from "@/services/userService";

interface InviteUserDialogProps {
    onUserInvited: () => void;
}

const InviteUserDialog = ({ onUserInvited }: InviteUserDialogProps) => {
    const tx = useTx();
    const [isOpen, setIsOpen] = useState(false);
    const [email, setEmail] = useState("");
    const [created, setCreated] = useState<CreatedInvitation | null>(null);
    const [role, setRole] = useState<AppRole | "operativo">("operativo");
    const [isSending, setIsSending] = useState(false);

    const resetForm = () => {
        setEmail("");
        setCreated(null);
        setRole("operativo" as AppRole);
    };

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!email) {
            toast.error("Por favor ingresa el correo electrónico del usuario");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
            toast.error("Por favor ingresa un email válido");
            return;
        }

        setIsSending(true);
        try {
            const invited = email.trim().toLowerCase();
            const token = await inviteUser(invited, role as AppRole);
            setCreated({ email: invited, token, emailError: await sendInvitationEmail(token) });
            onUserInvited();
        } catch (error: any) {
            console.error("Error inviting user:", error);
            toast.error(error.message || "Error al crear la invitación");
        } finally {
            setIsSending(false);
        }
    };

  return (
    <>
      <Button onClick={() => setIsOpen(true)}>
        <Plus aria-hidden="true" />
        {tx("Invitar usuario", "Invite user")}
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => { setIsOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-[580px]">
          {created ? (
            <InvitationResult invitation={created} onClose={() => { setIsOpen(false); resetForm(); }} />
          ) : (
          <form onSubmit={handleInvite} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{tx("Invitar usuario", "Invite user")}</DialogTitle>
              <DialogDescription>
                {tx("Le mandamos un correo para que cree su cuenta.", "We email them a link to create their account.")}
              </DialogDescription>
            </DialogHeader>
            <Field label="Email" htmlFor="invite-email">
              <Input id="invite-email" type="email" placeholder={tx("usuario@empresa.com", "user@company.com")} value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </Field>
            <RoleChoice value={role as AppRole} onChange={setRole} label={tx("Rol", "Role")} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setIsOpen(false); resetForm(); }} disabled={isSending}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit" disabled={isSending}>{isSending ? tx("Enviando...", "Sending...") : tx("Enviar invitación", "Send invitation")}</Button>
            </DialogFooter>
          </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default InviteUserDialog;
