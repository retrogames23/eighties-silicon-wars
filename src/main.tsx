import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource/share-tech-mono/latin-400.css";
import "@fontsource/barlow-semi-condensed/latin-500.css";
import "@fontsource/barlow-semi-condensed/latin-700.css";
import "@fontsource/barlow-semi-condensed/latin-800-italic.css";
import "./index.css";
import "./lib/i18n";
import { initScreen } from "@/lib/screen";
import { supabase } from "@/integrations/supabase/client";

/**
 * Links aus den Konto-Mails enden mit #access_token=… oder #error=…, die
 * Adressen des Spiels beginnen mit #/. Ohne Übersetzung zeigte das Spiel „404“.
 */
const openMailLink = async () => {
  const hash = window.location.hash;
  if (hash.length < 2 || hash.startsWith('#/')) return;
  const params = new URLSearchParams(hash.slice(1));
  let target = '#/';
  if (params.has('error')) target = '#/auth?expired';
  else if (params.has('access_token')) {
    // Supabase liest die Anmeldung aus der Adresse und leert sie danach; erst
    // dann darf die Adresse geändert werden, sonst geht das Ziel verloren.
    const { data } = await supabase.auth.getSession();
    if (!data.session) target = '#/auth?expired';
    else if (params.get('type') === 'recovery') target = '#/reset-password?type=recovery';
  }
  const url = new URL(window.location.href);
  url.hash = target;
  window.history.replaceState(null, '', url);
};

initScreen();
void openMailLink().catch(() => undefined).finally(() => createRoot(document.getElementById("root")!).render(<App />));
