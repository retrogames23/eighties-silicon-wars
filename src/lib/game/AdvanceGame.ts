// Übergänge einer Partie: ins nächste Quartal und beim Laden eines Spielstands.
import { generateSeedSalt, registerLoad, SAVE_SCUM_REPUTATION_PENALTY } from "@/lib/game/AntiExploit";
import type { GameState } from "@/lib/game/NewGame";
import { recentPress, tickWorldEvents, type PressArticle } from "@/lib/game/Playthrough";
import { followGoals } from "@/lib/game/PriceGoals";
import type { QuarterTurnResult } from "@/lib/game/types";
import { ModelRevisionManager } from "@/types/ComputerModel";
import type { AiWorldEvent } from "@/services/LivingWorldService";

/** Spielstand zu Beginn des nächsten Quartals. */
export function advanceGame(
  before: GameState, result: QuarterTurnResult,
  added: Pick<GameState, "salesAnalysis" | "chronicle"> & { events: AiWorldEvent[]; press: PressArticle[] },
): GameState {
  const { year, quarter } = before;
  // Geräte mit Preisziel antworten auf die neuen Preise der Rivalen.
  return followGoals({
    ...result.updatedGameState,
    quarter: quarter === 4 ? 1 : quarter + 1,
    year: quarter === 4 ? year + 1 : year,
    competitors: result.updatedCompetitors,
    salesAnalysis: added.salesAnalysis,
    chronicle: added.chronicle,
    totalRevenue: (before.totalRevenue || 0) + (result.quarterResults?.totalRevenue || 0),
    worldEvents: [...tickWorldEvents(before.worldEvents ?? [], year, quarter), ...added.events],
    pressArticles: [...recentPress(before.pressArticles ?? [], year, quarter), ...added.press],
  });
}

/** Bereitet einen geladenen Stand vor und zählt das Laden mit: Wer dasselbe Quartal immer wieder lädt, verliert Ruf. */
export function resumeGame(saved: GameState): { state: GameState; penaltyApplied: boolean; loads: number } {
  const { next, penaltyApplied } = registerLoad(saved.loadGuard, saved.year, saved.quarter);
  return {
    state: {
      ...saved,
      // Alte Spielstände: Modelle ohne Revision, noch kein Zufallswert.
      models: saved.models.length > 0 && !saved.models[0].revision
        ? ModelRevisionManager.migrateExistingModels(saved.models) : saved.models,
      seedSalt: saved.seedSalt ?? generateSeedSalt(),
      loadGuard: next,
      company: penaltyApplied
        ? { ...saved.company, reputation: Math.max(0, saved.company.reputation - SAVE_SCUM_REPUTATION_PENALTY) }
        : saved.company,
    },
    penaltyApplied,
    loads: next.loadCount,
  };
}
