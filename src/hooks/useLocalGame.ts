import { useEffect, useRef } from "react";
import type { GameState } from "@/lib/game/NewGame";
import { clearLocalGame, writeLocalGame } from "@/services/LocalGame";

/** So lange müssen Eingaben ruhen: Ein gezogener Regler ändert den Stand viele Male in der Sekunde. */
const QUIET_MS = 300;

/** Hält die laufende Partie im Browser fest und löscht sie, sobald sie beendet ist. */
export function useLocalGame(state: GameState, phase: "none" | "running" | "over", userId: string | null): void {
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (phase === "over") clearLocalGame();
    if (phase !== "running") {
      pending.current = null;
      return;
    }
    pending.current = () => {
      pending.current = null;
      writeLocalGame(state, userId);
    };
    const timer = window.setTimeout(() => pending.current?.(), QUIET_MS);
    return () => window.clearTimeout(timer);
  }, [state, phase, userId]);

  // Beim Verlassen nicht auf die Ruhezeit warten. Am Handy ist „hidden“ oft das letzte Ereignis.
  useEffect(() => {
    const flush = () => pending.current?.();
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);
}
