import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import { toast } from "sonner";
import { Field, useTx } from "@/components/app/kit";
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
import { inviteUser, type AppRole } from "@/services/userService";
import { copyInvitation } from "@/lib/copyInvitation";

interface InviteUserDialogProps {
    onUserInvited: () => void;
}

const InviteUserDialog = ({ onUserInvited }: InviteUserDialogProps) => {
    const tx = useTx();
    const [isOpen, setIsOpen] = useState(false);
    const [email, setEmail] = useState("");
    const [link, setLink] = useState("");
    const [role, setRole] = useState<AppRole | "operativo">("operativo");
    const [isSending, setIsSending] = useState(false);

    const resetForm = () => {
        setEmail("");
        setLink("");
        setRole("operativo" as AppRole);
    };

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!email) {
            toast.error("Por favor ingresa el correo electrónico del usuario");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            toast.error("Por favor ingresa un email válido");
            return;
        }

        setIsSending(true);
        try {
            setLink(await inviteUser(email.trim().toLowerCase(), role as AppRole));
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
          {link ? (
            <div className="flex flex-col gap-6">
              <DialogHeader>
                <DialogTitle>{tx("Pasale este enlace", "Share this link")}</DialogTitle>
                <DialogDescription className="break-words">
                  {tx(
                    `${email} crea su cuenta desde acá. No le mandamos ningún correo: enviáselo vos. Sirve una sola vez.`,
                    `${email} creates their account from here. We do not send any email: share it yourself. It works once.`,
                  )}
                </DialogDescription>
              </DialogHeader>
              <Input readOnly aria-label={tx("Enlace de la invitación", "Invitation link")} value={link} onFocus={(e) => e.currentTarget.select()} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { setIsOpen(false); resetForm(); }}>{tx("Listo", "Done")}</Button>
                <Button type="button" onClick={() => copyInvitation(link)}><Copy aria-hidden="true" />{tx("Copiar enlace", "Copy link")}</Button>
              </DialogFooter>
            </div>
          ) : (
          <form onSubmit={handleInvite} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{tx("Invitar usuario", "Invite user")}</DialogTitle>
              <DialogDescription>
                {tx("Te damos un enlace para que cree su cuenta con ese email.", "You get a link so they can create their account with that email.")}
              </DialogDescription>
            </DialogHeader>
            <Field label="Email" htmlFor="invite-email">
              <Input id="invite-email" type="email" placeholder={tx("usuario@empresa.com", "user@company.com")} value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </Field>
            <RoleChoice value={role as AppRole} onChange={setRole} label={tx("Rol", "Role")} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setIsOpen(false); resetForm(); }} disabled={isSending}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit" disabled={isSending}>{isSending ? tx("Creando...", "Creating...") : tx("Crear invitación", "Create invitation")}</Button>
            </DialogFooter>
          </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default InviteUserDialog;
