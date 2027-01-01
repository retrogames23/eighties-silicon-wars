import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "./index.css";
import "./lib/i18n";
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
  else if (params.get('type') === 'recovery' && params.has('access_token')) target = '#/reset-password?' + params.toString();
  // Die Anmeldung erst aus der Adresse lesen lassen, dann die Adresse ändern.
  else if (params.has('access_token')) await supabase.auth.getSession().catch(() => undefined);
  const url = new URL(window.location.href);
  url.hash = target;
  window.history.replaceState(null, '', url);
};

void openMailLink().finally(() => createRoot(document.getElementById("root")!).render(<App />));
