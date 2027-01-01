import { Loader2 } from "lucide-react";
import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Link, Outlet, Routes, Route } from "react-router-dom";
import { TopBar } from "@/components/frame/TopBar";
import Index from "./pages/Index";
const Auth = lazy(() => import("./pages/Auth"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));
import "@/lib/i18n";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });

/** Seiten außerhalb des Spiels: Der Name führt zurück zur Startseite. */
const PageFrame = () => (
  <>
    <TopBar><Link to="/" className="flex h-full items-center font-display">Computer Tycoon</Link></TopBar>
    <Outlet />
  </>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><Loader2 className="h-8 w-8 animate-spin" aria-hidden /></div>}>
        <HashRouter>
          <main>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route element={<PageFrame />}>
                <Route path="/auth" element={<Auth />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </main>
        </HashRouter>
      </Suspense>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
