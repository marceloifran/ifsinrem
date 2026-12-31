import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissionLabel } from "@/hooks/usePermissionLabel";
import {
  PERMISSION_DEFINITIONS,
  getCompanyPermissions,
  saveCompanyPermissions,
  type RolePermissionConfig,
  type PermissionKey,
} from "@/services/permissionService";

interface RolePermissionsManagerProps {
  companyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RolePermissionsManager({
  companyId,
  open,
  onOpenChange,
}: RolePermissionsManagerProps) {
  const tx = useTx();
  const permissionLabel = usePermissionLabel();
  const [saving, setSaving] = useState(false);
  const [matrix, setMatrix] = useState<Record<string, RolePermissionConfig>>({});

  useEffect(() => {
    if (open) {
      const current = getCompanyPermissions(companyId);
      setMatrix(current);
    }
  }, [open, companyId]);

  const togglePermission = (role: "supervisor" | "operario", key: PermissionKey) => {
    setMatrix((prev) => {
      const roleKey = role === "supervisor" ? "responsable" : "operativo";
      const currentRoleConfig = prev[roleKey] || prev[role] || {
        view_dashboard: true,
        view_operarios: true,
        manage_operarios: false,
        view_inventario: true,
        manage_inventario: false,
        view_transfers: true,
        manage_transfers: false,
        view_locations: false,
        manage_locations: false,
        view_reportes: false,
        view_configuracion: false,
        manage_company_config: false,
        manage_users_roles: false,
      };

      const updatedRoleConfig = {
        ...currentRoleConfig,
        [key]: !currentRoleConfig[key],
      };

      return {
        ...prev,
        [roleKey]: updatedRoleConfig,
        [role]: updatedRoleConfig,
      };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveCompanyPermissions(companyId, matrix);
      toast.success(tx("Permisos guardados para toda la empresa.", "Permissions saved for the whole company."));
      onOpenChange(false);
    } catch (error) {
      console.error("Error al guardar los permisos:", error);
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los permisos.");
    } finally {
      setSaving(false);
    }
  };

  const supervisorConfig = matrix["responsable"] || matrix["supervisor"] || getCompanyPermissions(companyId)["supervisor"];
  const operarioConfig = matrix["operativo"] || matrix["operario"] || getCompanyPermissions(companyId)["operario"];

  const roles = [
    { role: "supervisor" as const, label: tx("Supervisor", "Supervisor"), config: supervisorConfig },
    { role: "operario" as const, label: tx("Operario", "Worker"), config: operarioConfig },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[760px]">
        <DialogHeader>
          <DialogTitle>{tx("Permisos por rol", "Permissions by role")}</DialogTitle>
          <DialogDescription>{tx("Dueños y administradores siempre tienen acceso total.", "Owners and administrators always have full access.")}</DialogDescription>
        </DialogHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead><span className="sr-only">{tx("Permiso", "Permission")}</span></TableHead>
              {roles.map(({ role, label }) => <TableHead key={role} className="w-[92px] text-center sm:w-[140px]">{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {PERMISSION_DEFINITIONS.map(({ key }) => (
              <TableRow key={key}>
                <TableCell className="py-2.5">{permissionLabel(key)}</TableCell>
                {roles.map(({ role, label, config }) => (
                  <TableCell key={role} className="py-2.5 text-center">
                    <Switch
                      aria-label={`${permissionLabel(key)}, ${label.toLowerCase()}`}
                      checked={Boolean(config?.[key])}
                      onCheckedChange={() => togglePermission(role, key)}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{tx("Cancelar", "Cancel")}</Button>
          <Button type="button" onClick={handleSave} disabled={saving}>{saving ? tx("Guardando...", "Saving...") : tx("Guardar permisos", "Save permissions")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
