import { useState } from "react";
import { toast } from "sonner";
import { useRoleLabel, useTx } from "@/components/app/kit";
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
import { useAuth } from "@/contexts/AuthContext";
import { updateUserRole, roleLabels, type AppRole } from "@/services/userService";

interface RoleSelectorProps {
    userId: string;
    userName: string;
    currentRole: AppRole;
    onRoleChanged: () => void;
}

const RoleSelector = ({ userId, userName, currentRole, onRoleChanged }: RoleSelectorProps) => {
    const tx = useTx();
    const roleLabel = useRoleLabel();
    const { user } = useAuth();
    const [isOpen, setIsOpen] = useState(false);
    const [selectedRole, setSelectedRole] = useState<AppRole>(currentRole);
    const [isUpdating, setIsUpdating] = useState(false);

    const handleConfirm = async () => {
        if (!user || selectedRole === currentRole) {
            setIsOpen(false);
            return;
        }

        setIsUpdating(true);
        try {
            await updateUserRole(userId, selectedRole, user.id);
            toast.success(`Rol actualizado a ${roleLabels[selectedRole]}`);
            onRoleChanged();
            setIsOpen(false);
        } catch (error: any) {
            console.error('Error updating role:', error);
            toast.error(error.message || 'Error al actualizar el rol');
            setSelectedRole(currentRole); // Reset to current role
        } finally {
            setIsUpdating(false);
        }
    };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setSelectedRole(currentRole);
          setIsOpen(true);
        }}
      >
        {tx("Cambiar rol", "Change role")}
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{tx(`Cambiar el rol de ${userName}`, `Change ${userName}'s role`)}</DialogTitle>
            <DialogDescription>{tx(`Hoy es ${roleLabel(currentRole).toLowerCase()}.`, `Currently ${roleLabel(currentRole).toLowerCase()}.`)}</DialogDescription>
          </DialogHeader>
          <RoleChoice value={selectedRole} onChange={setSelectedRole} includeOwner={(currentRole as string) === "owner"} label={tx("Rol nuevo", "New role")} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsOpen(false)} disabled={isUpdating}>{tx("Cancelar", "Cancel")}</Button>
            <Button onClick={handleConfirm} disabled={isUpdating || selectedRole === currentRole}>
              {isUpdating ? tx("Guardando...", "Saving...") : tx("Guardar rol", "Save role")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RoleSelector;
