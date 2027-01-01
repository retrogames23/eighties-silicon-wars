// Die Zurück-Geste des Handys und der Zurück-Knopf des Browsers schließen, was zuletzt aufging:
// ein Fenster, die Werkstatt, einen Bereich. Erst auf der Startseite verlassen sie das Spiel.
//
// Jede offene Ebene hat einen Eintrag im Verlauf des Browsers. Schließt man sie im Spiel, geht auch
// der Verlauf einen Schritt zurück, damit „Zurück“ nie ins Leere läuft.

import { useEffect, useRef } from "react";

interface Layer { close: () => void }

const layers: Layer[] = [];
/** Einträge einer früheren Seitenansicht gehören nicht zu den heutigen Ebenen. */
const SESSION = `${Date.now()}-${Math.random()}`;
let ownStep = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const depth = (): number => {
  const state = history.state as { layer?: number; session?: string } | null;
  return state?.session === SESSION ? state.layer ?? 0 : 0;
};
// Der Zustand des Routers bleibt erhalten, er liegt im selben Eintrag.
const entry = (layer: number) => ({ ...(history.state as object | null), layer, session: SESSION });

/** Bringt den Verlauf auf die Zahl der offenen Ebenen. */
const sync = () => {
  if (ownStep) return;
  const now = depth();
  for (let i = now + 1; i <= layers.length; i++) history.pushState(entry(i), "");
  if (now > layers.length) {
    ownStep = true;
    history.go(layers.length - now);
  }
};
// Gesammelt: Wechselt ein Klick Bereich und Fenster zugleich, zählt nur das Ergebnis.
const schedule = (wait = 0) => {
  clearTimeout(timer);
  timer = setTimeout(sync, wait);
};

const onPopState = () => {
  if (ownStep) {
    ownStep = false;
    schedule();
    return;
  }
  for (const layer of layers.slice(depth()).reverse()) layer.close();
  // Blieb eine Ebene offen, etwa während gerechnet wird, bekommt sie ihren Eintrag zurück.
  schedule(400);
};
if (typeof window !== "undefined") {
  window.addEventListener("popstate", onPopState);
  // Sonst springt die Seite beim Schließen einer Ebene dorthin, wo sie beim Öffnen stand.
  history.scrollRestoration = "manual";
}

/** Solange `open` gilt, führt „Zurück“ zu `close`. */
export const useBackLayer = (open: boolean, close: () => void) => {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!open) return;
    const layer: Layer = { close: () => latest.current() };
    layers.push(layer);
    schedule();
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      schedule();
    };
  }, [open]);
};
