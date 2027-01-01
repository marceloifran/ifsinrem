import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  Building2,
  LayoutDashboard,
  LogOut,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  Shield,
  Truck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import LanguageSelector from "@/components/LanguageSelector";
import { AppThemeToggle, Brand, useRoleLabel, useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { checkRolePermission } from "@/services/permissionService";
import { cn } from "@/lib/utils";

interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

function useNavigation() {
  const { user, profile, isAdmin, isLoading } = useAuth();
  const tx = useTx();
  const role = profile?.role || user?.user_metadata?.role || (isAdmin ? "admin" : "owner");
  const can = (permission: Parameters<typeof checkRolePermission>[1]) => checkRolePermission(role, permission, profile?.company_id);
  const managesUsers = profile?.role === "owner" || profile?.role === "admin" || (!profile && isLoading) || can("manage_users_roles");

  const when = (allowed: boolean, item: NavItem) => (allowed ? [item] : []);
  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: tx("Operaciones", "Operations"),
      items: [
        ...when(can("view_dashboard"), { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard }),
        ...when(can("view_locations"), { path: "/ubicaciones", label: tx("Ubicaciones", "Locations"), icon: Building2 }),
        ...when(can("view_inventario"), { path: "/inventario", label: tx("Inventario", "Inventory"), icon: Boxes }),
        ...when(can("view_transfers"), { path: "/transferencias", label: tx("Transferencias", "Transfers"), icon: Truck }),
        { path: "/recepcion", label: tx("Recepción QR", "QR reception"), icon: QrCode },
      ],
    },
    {
      title: tx("Personal", "People"),
      items: [
        ...when(can("view_operarios"), { path: "/operarios", label: tx("Operarios", "Workers"), icon: Users }),
        ...when(can("view_reportes"), { path: "/reportes", label: tx("Reportes", "Reports"), icon: BarChart3 }),
      ],
    },
    {
      title: tx("Administración", "Administration"),
      items: [
        ...when(managesUsers, { path: "/usuarios", label: tx("Usuarios", "Users"), icon: Shield }),
        ...when(can("view_configuracion"), { path: "/configuracion", label: tx("Configuración", "Settings"), icon: Settings }),
      ],
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}

function useAccount() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const roleLabel = useRoleLabel();
  const plan = profile?.plan ? `, plan ${profile.plan.charAt(0).toUpperCase()}${profile.plan.slice(1)}` : "";
  return {
    name: profile?.name || user?.email?.split("@")[0] || "",
    detail: profile ? `${roleLabel(profile.role)}${plan}` : "",
    company: profile?.company_name || "",
    logout: async () => {
      try {
        await signOut();
      } finally {
        navigate("/auth");
      }
    },
  };
}

function CollapsedTip({ show, label, children }: { show: boolean; label: string; children: JSX.Element }) {
  if (!show) return children;
  return (
    <Tooltip delayDuration={100}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ collapsed, onToggleCollapsed, onOpenAssistant }: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenAssistant?: () => void;
}) {
  const { pathname } = useLocation();
  const groups = useNavigation();
  const account = useAccount();
  const tx = useTx();
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? tx("Agrandar el menú", "Expand menu") : tx("Achicar el menú", "Collapse menu");
  const assistantLabel = tx("Asistente por voz", "Voice assistant");
  const logoutLabel = tx("Cerrar sesión", "Sign out");

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col gap-6 border-r border-landing-line bg-landing-paper py-5 [@media(max-height:820px)]:gap-4 [@media(max-height:820px)]:py-3 transition-[width] duration-300 md:flex",
        collapsed ? "w-[76px] items-center px-3" : "w-[252px] px-4",
      )}
    >
      <div className={cn("flex items-center", collapsed ? "flex-col gap-3" : "justify-between pl-3")}>
        <Link to={pathname === "/superadmin" ? "/superadmin" : "/dashboard"} className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-ink">
          <Brand compact={collapsed} />
        </Link>
        <Button variant="ghost" size="icon" aria-label={toggleLabel} title={toggleLabel} onClick={onToggleCollapsed} className="text-landing-muted">
          <ToggleIcon aria-hidden="true" />
        </Button>
      </div>

      <nav aria-label={tx("Módulos", "Modules")} className="-mx-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-1 [@media(max-height:820px)]:gap-3">
        {groups.map((group) => (
          <div key={group.title} className="flex flex-col gap-0.5">
            {!collapsed && <span className="px-3 pb-1.5 text-[13px] text-landing-muted">{group.title}</span>}
            {group.items.map(({ path, label, icon: Icon }) => {
              const active = pathname === path;
              return (
                <CollapsedTip key={path} show={collapsed} label={label}>
                  <Link
                    to={path}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? label : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl text-[15px] transition-colors [@media(max-height:820px)]:min-h-9 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-landing-ink",
                      collapsed ? "w-11 justify-center" : "px-3",
                      active ? "bg-landing-stage font-semibold text-landing-ink" : "text-landing-soft hover:bg-landing-mist hover:text-landing-ink",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    {!collapsed && label}
                  </Link>
                </CollapsedTip>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={cn("flex flex-col gap-3.5", collapsed && "items-center")}>
        {onOpenAssistant && (
          <CollapsedTip show={collapsed} label={assistantLabel}>
            <Button variant="outline" size={collapsed ? "icon" : "default"} aria-label={collapsed ? assistantLabel : undefined} onClick={onOpenAssistant} className={collapsed ? "h-11 w-11" : "w-full"}>
              <Mic aria-hidden="true" />
              {!collapsed && assistantLabel}
            </Button>
          </CollapsedTip>
        )}
        {!collapsed && (
          <Link to="/configuracion" className="flex min-w-0 flex-col gap-0.5 border-t border-landing-line px-3 pt-3.5 text-[15px]">
            <span className="truncate font-medium">{account.name}</span>
            <span className="truncate text-[13px] text-landing-muted">{account.detail}</span>
          </Link>
        )}
        <div className={cn("flex items-center", collapsed ? "flex-col" : "justify-between")}>
          <AppThemeToggle />
          {!collapsed && <LanguageSelector />}
          <Button variant="ghost" size="icon" aria-label={logoutLabel} title={logoutLabel} onClick={account.logout} className="h-11 w-11">
            <LogOut aria-hidden="true" />
          </Button>
        </div>
      </div>
    </aside>
  );
}

/** Menú del celular: ocupa toda la pantalla, con las secciones en grande. */
export function MobileMenu({ open, onOpenChange, onOpenAssistant }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenAssistant?: () => void;
}) {
  const { pathname } = useLocation();
  const groups = useNavigation();
  const account = useAccount();
  const tx = useTx();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-landing-paper text-landing-ink data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-4 motion-reduce:animate-none md:hidden"
        >
          <DialogPrimitive.Title className="sr-only">{tx("Menú", "Menu")}</DialogPrimitive.Title>
          <div className="flex items-center justify-between py-2 pl-4 pr-2">
            <Brand />
            <div className="flex">
              <LanguageSelector />
              <AppThemeToggle />
              <DialogPrimitive.Close aria-label={tx("Cerrar menú", "Close menu")} className="grid h-11 w-11 place-items-center rounded-xl">
                <X className="h-5 w-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>
          <nav aria-label={tx("Módulos", "Modules")} className="flex flex-col gap-5 px-5 py-4">
            {groups.map((group) => (
              <div key={group.title} className="flex flex-col">
                <span className="pb-0.5 text-[13px] text-landing-muted">{group.title}</span>
                {group.items.map(({ path, label }) => (
                  <Link
                    key={path}
                    to={path}
                    onClick={() => onOpenChange(false)}
                    aria-current={pathname === path ? "page" : undefined}
                    className={cn("flex min-h-[46px] items-center text-[27px] font-semibold leading-[1.1] tracking-[-0.04em]", pathname === path && "underline decoration-2 underline-offset-[6px]")}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-3.5 px-5 pb-6 pt-4">
            {onOpenAssistant && (
              <Button variant="outline" className="w-full" onClick={onOpenAssistant}>
                <Mic aria-hidden="true" />
                {tx("Asistente por voz", "Voice assistant")}
              </Button>
            )}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{account.name}</span>
                <span className="truncate text-[13px] text-landing-muted">{account.company}</span>
              </div>
              <Button variant="ghost" onClick={account.logout}>
                <LogOut aria-hidden="true" />
                {tx("Salir", "Sign out")}
              </Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
