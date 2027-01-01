import { Copy } from "lucide-react";
import { useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { copyInvitation } from "@/lib/copyInvitation";
import { invitationLink } from "@/services/userService";

export interface CreatedInvitation { email: string; token: string; emailError: string | null }

/** Último paso de una invitación: dice si el correo salió y deja el enlace a mano. */
export function InvitationResult({ invitation, onClose }: { invitation: CreatedInvitation; onClose: () => void }) {
  const tx = useTx();
  const { email, token, emailError } = invitation;
  const link = invitationLink(token);
  return (
    <div className="flex flex-col gap-6">
      <DialogHeader>
        <DialogTitle>{emailError ? tx("Pasale este enlace", "Share this link") : tx("Invitación enviada", "Invitation sent")}</DialogTitle>
        <DialogDescription className="break-words">
          {emailError
            ? tx(
                `${emailError} La invitación quedó creada: enviale vos este enlace a ${email}. Sirve una sola vez.`,
                `The email was not sent. The invitation was created: share this link with ${email} yourself. It works once.`,
              )
            : tx(
                `Le mandamos un correo a ${email} para que cree su cuenta. Si no le llega, que revise el correo no deseado o pasale este enlace.`,
                `We emailed ${email} so they can create their account. If it does not arrive, ask them to check spam or share this link.`,
              )}
        </DialogDescription>
      </DialogHeader>
      <Input readOnly aria-label={tx("Enlace de la invitación", "Invitation link")} value={link} onFocus={(e) => e.currentTarget.select()} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tx("Listo", "Done")}</Button>
        <Button type="button" onClick={() => copyInvitation(link)}><Copy aria-hidden="true" />{tx("Copiar enlace", "Copy link")}</Button>
      </DialogFooter>
    </div>
  );
}
