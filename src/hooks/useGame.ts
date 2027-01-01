import { createContext, use } from "react";
import type { Change } from "@/hooks/useTimeline";
import type { DecisionLabel } from "@/lib/game/Decisions";
import type { DeskItem, Target } from "@/lib/game/Desk";
import type { GuideStep } from "@/lib/game/Guide";
import type { Forecast } from "@/lib/game/Forecast";
import type { GameState } from "@/lib/game/NewGame";

/** Was jede Seite und jedes Blatt der Firma braucht. */
export interface Game {
  game: GameState;
  forecast: Forecast | null;
  /** Was ansteht, das Wichtigste zuerst. */
  items: DeskItem[];
  /** Die letzte Entscheidung dieses Quartals, solange sie sich zurücknehmen lässt. */
  last: DecisionLabel | null;
  /** Nächster Schritt im geführten ersten Jahr. */
  guide: GuideStep | null;
  hideGuide: () => void;
  decide: (label: DecisionLabel, change: Change, notice?: string | true) => void;
  undo: () => void;
  /** Endgültig, ohne Weg zurück. */
  commit: (change: Change) => void;
  /** Kein Zug des Spielers. */
  amend: (change: Change) => void;
  open: (target: Target) => void;
  close: () => void;
}

export const GameContext = createContext<Game | null>(null);

export const useGame = (): Game => {
  const game = use(GameContext);
  if (!game) throw new Error("useGame needs GameContext");
  return game;
};
