import { useId } from "react";
import { Check, Crown, Eye, Shield, Users } from "lucide-react";
import { useRoleLabel, useTx } from "@/components/app/kit";
import type { AppRole } from "@/services/userService";

/** Elección de rol con lo que puede hacer cada uno. */
export function RoleChoice({ value, onChange, label, includeOwner }: {
  value: AppRole; onChange: (role: AppRole) => void; label: string; includeOwner?: boolean;
}) {
  const tx = useTx();
  const roleLabel = useRoleLabel();
  const name = useId();
  const roles = [
    ...(includeOwner ? [{ role: "owner", icon: Crown, text: tx("Tiene acceso total", "Has full access") }] : []),
    { role: "admin", icon: Shield, text: tx("Controla la empresa y los accesos", "Controls the company and who gets in") },
    { role: "responsable", icon: Eye, text: tx("Gestiona personal, stock y despachos", "Manages workers, stock and dispatches") },
    { role: "operativo", icon: Users, text: tx("Consulta y firma", "Views and signs") },
  ];
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium text-landing-soft">{label}</legend>
      {roles.map(({ role, icon: Icon, text }) => (
        <label
          key={role}
          className="group flex min-h-[68px] cursor-pointer items-center gap-3.5 rounded-[14px] border border-landing-edge px-4 py-2.5 transition-colors has-[:checked]:border-landing-ink has-[:checked]:bg-landing-stage has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-landing-ink"
        >
          <input type="radio" name={name} className="sr-only" checked={value === role} onChange={() => onChange(role as AppRole)} />
          <Icon className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-semibold">{roleLabel(role)}</span>
            <span className="text-sm text-landing-muted">{text}</span>
          </span>
          <Check className="h-[19px] w-[19px] shrink-0 opacity-0 group-has-[:checked]:opacity-100" aria-hidden="true" />
        </label>
      ))}
    </fieldset>
  );
}
