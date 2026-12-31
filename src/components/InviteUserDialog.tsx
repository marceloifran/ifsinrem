import { useState } from "react";
import { Plus } from "lucide-react";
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

interface InviteUserDialogProps {
    onUserInvited: () => void;
}

const InviteUserDialog = ({ onUserInvited }: InviteUserDialogProps) => {
    const tx = useTx();
    const [isOpen, setIsOpen] = useState(false);
    const [email, setEmail] = useState("");
    const [name, setName] = useState("");
    const [role, setRole] = useState<AppRole | "operativo">("operativo");
    const [isSending, setIsSending] = useState(false);

    const resetForm = () => {
        setEmail("");
        setName("");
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
            const userName = name.trim() || email.split('@')[0];
            const res = await inviteUser(email.trim().toLowerCase(), userName, role as any);

            if (res.success) {
                toast.success(res.message || `Invitación creada para ${email}`);
                setIsOpen(false);
                resetForm();
                onUserInvited();
            } else {
                toast.error(res.message || "Error al procesar la invitación");
            }
        } catch (error: any) {
            console.error("Error inviting user:", error);
            toast.error(error.message || "Error al enviar la invitación");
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
          <form onSubmit={handleInvite} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{tx("Invitar usuario", "Invite user")}</DialogTitle>
              <DialogDescription>
                {tx("Crea su contraseña al registrarse con ese email.", "They create their password when signing up with that email.")}
              </DialogDescription>
            </DialogHeader>
            <Field label="Email" htmlFor="invite-email">
              <Input id="invite-email" type="email" placeholder={tx("usuario@empresa.com", "user@company.com")} value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </Field>
            <RoleChoice value={role as AppRole} onChange={setRole} label={tx("Rol", "Role")} />
            <Field label={tx("Nombre o referencia (opcional)", "Name or reference (optional)")} htmlFor="invite-name">
              <Input id="invite-name" placeholder={tx("Ej: Juan Pérez", "e.g. John Doe")} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setIsOpen(false); resetForm(); }} disabled={isSending}>{tx("Cancelar", "Cancel")}</Button>
              <Button type="submit" disabled={isSending}>{isSending ? tx("Creando...", "Creating...") : tx("Crear invitación", "Create invitation")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default InviteUserDialog;
