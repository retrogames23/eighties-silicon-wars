import type { User } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import { toast } from "@/hooks/use-toast";
import { resumeGame } from "@/lib/game/AdvanceGame";
import { SAVE_SCUM_REPUTATION_PENALTY, SAVE_SCUM_THRESHOLD } from "@/lib/game/AntiExploit";
import type { GameState } from "@/lib/game/NewGame";
import { isLegacySave, withUniqueModelIds } from "@/lib/game/Playthrough";
import { formatters } from "@/lib/i18n";
import { importLegacyPlaythrough } from "@/services/LegacyAccountImport";
import type { LocalGame } from "@/services/LocalGame";
import { latestGame } from "@/services/SaveGames";

/** Spielstände laden: ein bestimmter oder der neueste. */
export function useLoadGame(user: User | null, localGame: LocalGame | null, onLoaded: (state: GameState) => void) {
  const { t } = useTranslation(["toast", "game"]);

  const loadGame = async (saved: GameState) => {
    let loaded: GameState = { ...saved, models: withUniqueModelIds(saved.models ?? []) };
    // Alte Spielstände: Team, Kredite usw. lagen je Benutzer in der Datenbank.
    // Schlägt das Lesen fehl, wird NICHT geladen — sonst wären Team und Schulden weg.
    if (isLegacySave(saved) && user) loaded = { ...loaded, ...await importLegacyPlaythrough(user.id) };

    const { state, penaltyApplied, loads } = resumeGame(loaded);
    onLoaded(state);

    const quarter = formatters.quarter(state.quarter, state.year);
    if (penaltyApplied) {
      toast({
        title: t("toast:reload.penaltyTitle"),
        description: t("toast:reload.penaltyDesc", { quarter, loads, penalty: SAVE_SCUM_REPUTATION_PENALTY }),
        variant: "destructive",
      });
    } else if (loads >= 2) {
      toast({ title: t("toast:reload.hintTitle"), description: t("toast:reload.hintDesc", { quarter, loads, limit: SAVE_SCUM_THRESHOLD }) });
    }
  };

  /**
   * „Weiterspielen“ auf der Startseite: der neuere Stand aus Browser und Konto. Der Stand im Browser
   * ist immer der letzte, zählt also nicht als erneutes Laden desselben Quartals.
   */
  const continueGame = async () => {
    try {
      const saved = user && await latestGame(user.id).catch((err: unknown) => {
        if (!localGame) throw err;
        console.warn("[ContinueGame] account not reachable, using this browser", err);
        return null;
      });
      if (localGame && (!saved || localGame.savedAt >= saved.savedAt)) onLoaded(localGame.state);
      else if (saved) await loadGame(saved.state);
      else toast({ title: t("game:intro.noSavedGames"), variant: "destructive" });
    } catch (err) {
      console.error("[ContinueGame] failed:", err);
      toast({ title: t("toast:saveGame.loadError"), variant: "destructive" });
    }
  };

  return { loadGame, continueGame };
}
