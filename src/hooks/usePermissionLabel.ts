import { useTx } from "@/components/app/kit";
import type { PermissionKey } from "@/services/permissionService";

export function usePermissionLabel() {
  const tx = useTx();
  const labels: Record<PermissionKey, string> = {
    view_dashboard: tx("Ver el dashboard", "View the dashboard"),
    view_locations: tx("Ver ubicaciones", "View locations"),
    manage_locations: tx("Crear y editar ubicaciones", "Create and edit locations"),
    view_transfers: tx("Ver transferencias", "View transfers"),
    manage_transfers: tx("Gestionar despachos", "Manage dispatches"),
    view_operarios: tx("Ver operarios", "View workers"),
    manage_operarios: tx("Crear, editar e importar operarios", "Create, edit and import workers"),
    view_inventario: tx("Ver inventario", "View inventory"),
    manage_inventario: tx("Gestionar stock e ítems", "Manage stock and items"),
    view_reportes: tx("Ver reportes y planilla 299", "View reports and Form 299"),
    view_configuracion: tx("Ver configuración", "View settings"),
    manage_company_config: tx("Editar datos de la empresa", "Edit company details"),
    manage_users_roles: tx("Gestionar usuarios y roles", "Manage users and roles"),
  };
  return (key: PermissionKey) => labels[key];
}
