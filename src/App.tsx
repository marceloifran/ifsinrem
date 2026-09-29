import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { lazy, Suspense, useEffect } from "react";
import { Loader2 } from "lucide-react";

// Code-splitting de páginas para carga ultrarrápida en conexiones lentas
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const UserSettings = lazy(() => import("./pages/UserSettings"));
const Reports = lazy(() => import("./pages/Reports"));
const Welcome = lazy(() => import("./pages/Welcome"));
const Employees = lazy(() => import("./pages/Employees"));
const EPPInventory = lazy(() => import("./pages/EPPInventory"));
const Locations = lazy(() => import("./pages/Locations"));
const Transfers = lazy(() => import("./pages/Transfers"));
const MobileReception = lazy(() => import("./pages/MobileReception"));
const VerifyDelivery = lazy(() => import("./pages/VerifyDelivery"));
const UserManagement = lazy(() => import("./pages/UserManagement"));
const SuperAdmin = lazy(() => import("./pages/SuperAdmin"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const Security = lazy(() => import("./pages/Security"));

const PageLoader = () => (
  <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background text-foreground animate-fade-in">
    <div className="flex flex-col items-center gap-3">
      <div className="h-10 w-10 rounded-xl overflow-hidden shadow-md border border-emerald-500/30 flex items-center justify-center bg-slate-950/80">
        <img src="/logo.png" alt="Logo" className="h-full w-full object-cover rounded-xl" />
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
        <span>Cargando módulo...</span>
      </div>
    </div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes cache - avoid unnecessary repeated API requests
      gcTime: 1000 * 60 * 30,    // 30 minutes memory persistence
      refetchOnWindowFocus: false, // Do not refetch when switching tabs/windows
      refetchOnReconnect: false,
    },
  },
});

const App = () => {
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner position="top-center" />
            <BrowserRouter>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/ubicaciones" element={<Locations />} />
                  <Route path="/inventario" element={<EPPInventory />} />
                  <Route path="/transferencias" element={<Transfers />} />
                  <Route path="/recepcion" element={<MobileReception />} />
                  <Route path="/recepcion/:trackingCode" element={<MobileReception />} />
                  <Route path="/operarios" element={<Employees />} />
                  <Route path="/configuracion" element={<UserSettings />} />
                  <Route path="/usuarios" element={<UserManagement />} />
                  <Route path="/superadmin" element={<SuperAdmin />} />
                  <Route path="/reportes" element={<Reports />} />
                  <Route path="/bienvenida" element={<Welcome />} />
                  <Route path="/verificar-constancia/:id" element={<VerifyDelivery />} />
                  <Route path="/nosotros" element={<AboutUs />} />
                  <Route path="/seguridad" element={<Security />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
};

export default App;
