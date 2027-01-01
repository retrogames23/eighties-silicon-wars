// Die laufende Partie in diesem Browser. So überlebt sie Neuladen, „Zurück“ und einen leeren Akku, auch ohne Konto.
import type { GameState } from "@/lib/game/NewGame";

const KEY = "computer-tycoon.game";

export interface LocalGame {
  /** null: als Gast gespielt. */
  userId: string | null;
  savedAt: number;
  state: GameState;
}

/** Was hier liegt und diesem Benutzer gehört. Eine als Gast begonnene Partie darf jeder fortsetzen. */
export const readLocalGame = (userId: string | null): LocalGame | null => {
  try {
    const game = JSON.parse(localStorage.getItem(KEY) ?? "null") as LocalGame | null;
    if (!game?.state?.company || !Array.isArray(game.state.models)) return null;
    return game.userId === null || game.userId === userId ? game : null;
  } catch {
    return null;
  }
};

/** Gibt false zurück, wenn der Browser nichts speichert, etwa bei vollem Speicher. */
export const writeLocalGame = (state: GameState, userId: string | null): boolean => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, savedAt: Date.now(), state } satisfies LocalGame));
    return true;
  } catch (error) {
    console.warn("[LocalGame] not saved", error);
    return false;
  }
};

/** Nach dem Speichern im Konto: Der Stand hier ist derselbe und soll nicht als älter gelten. */
export const touchLocalGame = (): void => {
  try {
    const game = JSON.parse(localStorage.getItem(KEY) ?? "null") as LocalGame | null;
    if (game) localStorage.setItem(KEY, JSON.stringify({ ...game, savedAt: Date.now() }));
  } catch { /* dann gilt eben der Stand im Konto */ }
};

export const clearLocalGame = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch { /* ohne Speicher gibt es nichts zu löschen */ }
};
