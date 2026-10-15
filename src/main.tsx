import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { queryClient } from "./lib/queryClient";
import { ErrorBoundary } from "./components/ErrorBoundary";
import App from "./App.tsx";
import "./index.css";

if ("caches" in window) {
    void window.caches.delete("supabase-offline-data").catch((error: unknown) => {
        console.error("No se pudo borrar la caché offline antigua de Supabase:", error);
    });
}

createRoot(document.getElementById("root")!).render(
    <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
            <App />
            {/* Solo mostrar DevTools en desarrollo */}
            {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
        </QueryClientProvider>
    </ErrorBoundary>
);
