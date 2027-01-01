import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { EntryScreen } from "@/components/app/EntryScreen";
import { Loading } from "@/components/app/Loading";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { MotionConfig } from "framer-motion";

const lazyPage = (load: () => Promise<{ default: ComponentType }>) => Object.assign(lazy(load), { preload: load });

// Code-splitting de páginas para carga ultrarrápida en conexiones lentas
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const Dashboard = lazyPage(() => import("./pages/Dashboard"));
const Ask = lazyPage(() => import("./pages/Ask"));
const UserSettings = lazyPage(() => import("./pages/UserSettings"));
const Reports = lazyPage(() => import("./pages/Reports"));
const Welcome = lazyPage(() => import("./pages/Welcome"));
const Employees = lazyPage(() => import("./pages/Employees"));
const EPPInventory = lazyPage(() => import("./pages/EPPInventory"));
const Locations = lazyPage(() => import("./pages/Locations"));
const Transfers = lazyPage(() => import("./pages/Transfers"));
const MobileReception = lazyPage(() => import("./pages/MobileReception"));
const VerifyDelivery = lazy(() => import("./pages/VerifyDelivery"));
const UserManagement = lazyPage(() => import("./pages/UserManagement"));
const SuperAdmin = lazy(() => import("./pages/SuperAdmin"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const Security = lazy(() => import("./pages/Security"));

type Page = ReturnType<typeof lazyPage>;

const PageLoader = () => <Loading className="min-h-screen bg-landing-paper" />;

/**
 * Sin sesión manda a ingresar y después vuelve a la página pedida.
 * La página se muestra recién con el usuario y sus permisos; mientras tanto se va bajando su código.
 */
const Private = ({ page: PageComponent }: { page: Page }) => {
  const { user, isLoading } = useAuth();
  const { pathname, search } = useLocation();
  useEffect(() => {
    PageComponent.preload().catch(() => undefined);
  }, [PageComponent]);
  if (isLoading) return <PageLoader />;
  if (!user) return <Navigate to="/auth" replace state={{ from: pathname + search }} />;
  return <PageComponent />;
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
                <Route path="/dashboard" element={<Private page={Dashboard} />} />
                <Route path="/preguntar" element={<Private page={Ask} />} />
                <Route path="/ubicaciones" element={<Private page={Locations} />} />
                <Route path="/inventario" element={<Private page={EPPInventory} />} />
                <Route path="/transferencias" element={<Private page={Transfers} />} />
                <Route path="/recepcion" element={<Private page={MobileReception} />} />
                <Route path="/recepcion/:trackingCode" element={<Private page={MobileReception} />} />
                <Route path="/operarios" element={<Private page={Employees} />} />
                <Route path="/configuracion" element={<Private page={UserSettings} />} />
                <Route path="/usuarios" element={<Private page={UserManagement} />} />
                <Route path="/superadmin" element={<SuperAdmin />} />
                <Route path="/reportes" element={<Private page={Reports} />} />
                <Route path="/bienvenida" element={<Private page={Welcome} />} />
                <Route path="/verificar-constancia/:id" element={<VerifyDelivery />} />
                <Route path="/nosotros" element={<AboutUs />} />
                <Route path="/seguridad" element={<Security />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            <EntryScreen />
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </LanguageProvider>
    </MotionConfig>
  );
};

export default App;
