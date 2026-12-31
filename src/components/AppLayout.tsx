import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Boxes, LayoutDashboard, Menu, QrCode, Users } from "lucide-react";
import { AppThemeToggle, Brand, useTx } from "@/components/app/kit";
import { useAuth } from "@/contexts/AuthContext";
import { checkRolePermission } from "@/services/permissionService";
import { cn } from "@/lib/utils";
import { MobileMenu, Sidebar } from "./Sidebar";

const AIAssistant = lazy(() => import("@/components/ai/AIAssistantButton").then((m) => ({ default: m.AIAssistant })));

const COLLAPSED_KEY = "ifsinrem_sidebar_collapsed";

export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { user, profile, isAdmin } = useAuth();
  const tx = useTx();
  const [menuOpen, setMenuOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantLoaded, setAssistantLoaded] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "true");

  useEffect(() => setMenuOpen(false), [pathname]);

  const toggleCollapsed = () => {
    localStorage.setItem(COLLAPSED_KEY, String(!collapsed));
    setCollapsed(!collapsed);
  };

  const openAssistant = () => {
    setMenuOpen(false);
    setAssistantLoaded(true);
    setAssistantOpen(true);
  };
  const assistant = profile?.company_id ? openAssistant : undefined;

  const role = profile?.role || user?.user_metadata?.role || (isAdmin ? "admin" : "owner");
  const can = (permission: Parameters<typeof checkRolePermission>[1]) => checkRolePermission(role, permission, profile?.company_id);
  const shortcuts = [
    ...(can("view_dashboard") ? [{ path: "/dashboard", label: tx("Inicio", "Home"), icon: LayoutDashboard }] : []),
    ...(can("view_inventario") ? [{ path: "/inventario", label: tx("Stock", "Stock"), icon: Boxes }] : []),
    { path: "/recepcion", label: tx("Recibir", "Receive"), icon: QrCode },
    ...(can("view_operarios") ? [{ path: "/operarios", label: tx("Operarios", "Workers"), icon: Users }] : []),
  ];

  return (
    <div className="min-h-screen bg-landing-paper text-landing-ink">
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} onOpenAssistant={assistant} />

      <div className={cn("flex min-h-screen min-w-0 flex-col transition-[padding] duration-300", collapsed ? "md:pl-[76px]" : "md:pl-[252px]")}>
        <header className="sticky top-0 z-30 flex items-center justify-between bg-landing-paper py-2 pl-4 pr-2 md:hidden">
          <Link to={pathname === "/superadmin" ? "/superadmin" : "/dashboard"} className="rounded-lg">
            <Brand />
          </Link>
          <div className="flex">
            <AppThemeToggle />
            <button
              type="button"
              aria-label={tx("Abrir menú", "Open menu")}
              onClick={() => setMenuOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-landing-ink"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {profile?.is_frozen && pathname !== "/superadmin" && (
          <p role="status" className="border-b border-landing-line bg-landing-stage px-4 py-3 text-center text-[15px]">
            <strong className="font-semibold">{tx("La cuenta de tu empresa está suspendida.", "Your company's account is suspended.")}</strong>{" "}
            {tx("Podés consultar todo, pero no cargar ni modificar datos.", "You can view everything, but not add or change data.")}
          </p>
        )}
        <div className="min-w-0 flex-1 pb-20 md:pb-0">{children}</div>
      </div>

      {pathname !== "/superadmin" && (
        <nav
          aria-label={tx("Accesos", "Shortcuts")}
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-landing-line bg-landing-paper px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:hidden"
        >
          {shortcuts.map(({ path, label, icon: Icon }) => {
            const active = pathname === path;
            return (
              <Link
                key={path}
                to={path}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[13px]",
                  active ? "font-semibold text-landing-ink" : "text-landing-muted",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>
      )}

      <MobileMenu open={menuOpen} onOpenChange={setMenuOpen} onOpenAssistant={assistant} />

      {assistantLoaded && (
        <Suspense fallback={null}>
          <AIAssistant open={assistantOpen} onOpenChange={setAssistantOpen} />
        </Suspense>
      )}
    </div>
  );
}

export default AppLayout;
