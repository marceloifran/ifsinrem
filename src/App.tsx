import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { lazy, Suspense, useEffect } from "react";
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
    </MotionConfig>
  );
};

export default App;
