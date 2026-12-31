// Ende der Partie: Schlusswertung und Bankrott.
import { playerValue, valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID } from "@/lib/game/Market";
import type { MarketShares } from "@/lib/game/MarketShare";
import type { Competitor, GameEndCondition } from "@/lib/game/types";

/** Letztes gespieltes Quartal. */
export const FINAL_YEAR = 1992;
export const FINAL_QUARTER = 4;

/** Schlusswertung: Rang nach Firmenwert. Der Marktanteil wird nur angezeigt. */
export function finalResults(gameState: any, shares: MarketShares, competitors: Competitor[]): GameEndCondition {
  const playerMarketShare = shares.player;
  const ranking = valueRanking({ ...gameState, company: { ...gameState.company, marketShare: playerMarketShare } }, competitors);
  const playerRank = ranking.findIndex(r => r.id === PLAYER_ID) + 1;

  const outcome = playerRank === 1 ? 'win' : playerRank <= 3 ? 'podium' : 'other';

  return {
    isGameEnded: true,
    outcome,
    finalResults: {
      playerRank,
      companyValue: playerValue(gameState).total,
      ranking,
      finalMarketShare: playerMarketShare,
      totalRevenue: gameState.totalRevenue || 0,
      customChipsCount: gameState.customChips?.length || 0
    }
  };
}

/** Vorzeitiges Ende. `gameState` ist der Stand nach dem Quartal, noch mit dessen Datum. */
export function bankruptcyResults(gameState: any, marketShare: number, limit: number): GameEndCondition {
  return {
    isGameEnded: true,
    outcome: "bankrupt",
    bankruptcy: { quarter: gameState.quarter, year: gameState.year, limit },
    finalResults: {
      playerRank: 99,
      companyValue: playerValue(gameState).total,
      ranking: [],
      finalMarketShare: marketShare,
      totalRevenue: gameState.totalRevenue,
      customChipsCount: gameState.customChips.length,
    },
  };
}
