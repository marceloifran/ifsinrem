import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";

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
  <div role="status" aria-label="Cargando / Loading" className="grid min-h-screen w-full place-items-center bg-landing-paper">
    <img src="/logo.png" alt="" width={48} height={48} className="h-12 w-12 animate-pulse rounded-[14px] object-cover" />
  </div>
);

/** Sin sesión manda a ingresar y después vuelve a la página pedida. */
const RequireAuth = ({ children }: { children: ReactNode }) => {
  const { user, isLoading } = useAuth();
  const { pathname, search } = useLocation();
  if (!isLoading && !user) return <Navigate to="/auth" replace state={{ from: pathname + search }} />;
  return <>{children}</>;
};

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
    <MotionConfig reducedMotion="user">
    <LanguageProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner position="top-center" />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
                <Route path="/ubicaciones" element={<RequireAuth><Locations /></RequireAuth>} />
                <Route path="/inventario" element={<RequireAuth><EPPInventory /></RequireAuth>} />
                <Route path="/transferencias" element={<RequireAuth><Transfers /></RequireAuth>} />
                <Route path="/recepcion" element={<RequireAuth><MobileReception /></RequireAuth>} />
                <Route path="/recepcion/:trackingCode" element={<RequireAuth><MobileReception /></RequireAuth>} />
                <Route path="/operarios" element={<RequireAuth><Employees /></RequireAuth>} />
                <Route path="/configuracion" element={<RequireAuth><UserSettings /></RequireAuth>} />
                <Route path="/usuarios" element={<RequireAuth><UserManagement /></RequireAuth>} />
                <Route path="/superadmin" element={<SuperAdmin />} />
                <Route path="/reportes" element={<RequireAuth><Reports /></RequireAuth>} />
                <Route path="/bienvenida" element={<RequireAuth><Welcome /></RequireAuth>} />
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
    </MotionConfig>
  );
};

export default App;
