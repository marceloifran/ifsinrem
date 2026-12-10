import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { HeroUIProvider } from "@heroui/react";
import { queryClient } from "./lib/queryClient";
import { ErrorBoundary } from "./components/ErrorBoundary";
import App from "./App.tsx";
import "@fontsource-variable/geist";
import "./index.css";

if (import.meta.env.DEV && "serviceWorker" in navigator) {
    const reloadKey = "sentinel-dev-service-worker-cleanup";
    void navigator.serviceWorker.getRegistrations().then(async (registrations) => {
        const sameOriginRegistrations = registrations.filter(
            (registration) => new URL(registration.scope).origin === window.location.origin
        );
        const hasStaleController = Boolean(navigator.serviceWorker.controller);

        if (sameOriginRegistrations.length === 0 && !hasStaleController) {
            sessionStorage.removeItem(reloadKey);
            return;
        }

        await Promise.all(sameOriginRegistrations.map((registration) => registration.unregister()));

        const workboxCaches = (await window.caches.keys()).filter((name) => name.startsWith("workbox-"));
        await Promise.all(workboxCaches.map((name) => window.caches.delete(name)));

        if (!sessionStorage.getItem(reloadKey)) {
            sessionStorage.setItem(reloadKey, "1");
            window.location.reload();
        }
    }).catch((error: unknown) => {
        console.error("No se pudo limpiar el service worker de desarrollo:", error);
    });
}

if ("caches" in window) {
    void window.caches.delete("supabase-offline-data").catch((error: unknown) => {
        console.error("No se pudo borrar la caché offline antigua de Supabase:", error);
    });
}

createRoot(document.getElementById("root")!).render(
    <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
            <HeroUIProvider>
                <App />
            </HeroUIProvider>
            {/* Solo mostrar DevTools en desarrollo */}
            {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
        </QueryClientProvider>
    </ErrorBoundary>
);
