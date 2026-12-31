import { Crown, Eye, Shield, Users } from "lucide-react";
import { TwoLines, useRoleLabel, useShortDate, useTx } from "@/components/app/kit";
import { useAuth } from "@/contexts/AuthContext";
import type { UserWithRole } from "@/services/userService";
import RoleSelector from "./RoleSelector";

const roleIcons = { owner: Crown, admin: Shield, responsable: Eye } as Record<string, typeof Users>;

const UserTable = ({ users, onRoleChanged }: { users: UserWithRole[]; onRoleChanged: () => void }) => {
  const tx = useTx();
  const roleLabel = useRoleLabel();
  const shortDate = useShortDate();
  const { user: currentUser } = useAuth();

  return (
    <ul className="border-t border-landing-line">
      {users.map((user) => {
        const Icon = roleIcons[user.role] || Users;
        return (
          <li key={user.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2.5 border-b border-landing-line py-[18px] md:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,2fr)_130px]">
            <TwoLines className="break-words" title={user.name} sub={user.email} />
            <span className="order-last inline-flex items-center gap-2 text-[15px] md:order-none">
              <Icon className="h-4 w-4 text-landing-muted" aria-hidden="true" />
              {roleLabel(user.role)}
            </span>
            <span className="order-last text-right text-[15px] text-landing-soft md:order-none md:text-left">
              <span className="sr-only">{tx("Alta: ", "Added: ")}</span>
              {shortDate(user.created_at, true)}
            </span>
            <div className="text-right">
              {user.id === currentUser?.id ? (
                <span className="text-sm text-landing-muted">{tx("Tu cuenta", "Your account")}</span>
              ) : (
                <RoleSelector userId={user.id} userName={user.name} currentRole={user.role} onRoleChanged={onRoleChanged} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};

export default UserTable;
