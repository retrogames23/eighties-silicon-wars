// Rechnet ein Quartal ab. Jeder Schritt steht in einer eigenen Datei unter ./turn.
import { rivalsOf } from "@/lib/game/CompetitorAI";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { bankruptcyResults, FINAL_QUARTER, FINAL_YEAR, finalResults } from "@/lib/game/GameEnd";
import { trailingShares, withShares, type RivalUnitHistory } from "@/lib/game/MarketShare";
import { nextState } from "@/lib/game/turn/nextState";
import { planNextQuarter } from "@/lib/game/turn/plan";
import { prepareQuarter } from "@/lib/game/turn/prepare";
import { reportQuarter } from "@/lib/game/turn/report";
import { sellQuarter } from "@/lib/game/turn/sell";
import { settleAccounts } from "@/lib/game/turn/settle";
import { checkSolvency } from "@/lib/game/turn/solvency";
import { updateStanding } from "@/lib/game/turn/standing";
import type { TurnState } from "@/lib/game/turn/types";
import type { Competitor, QuarterTurnResult } from "@/lib/game/types";

/** Spielstand von nach dem Spielende: nichts mehr zu rechnen, nur die Schlusswertung. */
function afterTheEnd(gameState: TurnState): QuarterTurnResult {
  const rivalHistory: RivalUnitHistory = gameState.rivalUnitHistory ?? {};
  // Ältere Spielstände haben keine Verkäufe der Rivalen, aber die Anteile.
  const shares = Object.keys(rivalHistory).length > 0
    ? trailingShares(gameState.unitHistory ?? [], rivalHistory)
    : {
      player: gameState.company.marketShare ?? 0,
      rivals: Object.fromEntries((gameState.competitors ?? []).map((c: Competitor) => [c.id, c.marketShare])),
    };
  const competitors = withShares(
    rivalsOf(gameState.competitors, getDifficultyFromGameState(gameState), FINAL_YEAR, FINAL_QUARTER), shares,
  );
  return {
    updatedGameState: gameState,
    quarterResults: null,
    updatedCompetitors: competitors,
    gameEndCondition: finalResults(gameState, shares, competitors),
    newsEvents: [],
    marketData: null,
  };
}

export class GameMechanics {
  /**
   * Berechnet ein Quartal. Rein aus dem übergebenen Spielstand: keine
   * Datenbank, kein Netz, kein Math.random — gleicher Stand, gleiches Ergebnis.
   * Mit `forecast` gilt ein vorgegebener Zufall (siehe Forecast.ts).
   */
  static async processQuarterTurn(
    gameState: TurnState, _competitors?: Competitor[], forecast?: { luck: (firmId: string) => number },
  ): Promise<QuarterTurnResult> {
    if (gameState.year > FINAL_YEAR) return afterTheEnd(gameState);

    const setup = prepareQuarter(gameState);
    const sales = sellQuarter(gameState, setup, forecast?.luck);
    const plan = planNextQuarter(gameState, setup, sales);
    const accounts = settleAccounts(gameState, setup, sales, plan);
    const standing = updateStanding(gameState, setup, sales, accounts);
    const solvency = checkSolvency(gameState, setup, accounts);
    const turn = { setup, sales, plan, accounts, standing, solvency };
    const next = nextState(gameState, turn);
    const { updatedGameState, nextCompetitors } = next;

    // Das letzte Quartal wird gespielt und zählt — erst danach endet die Partie.
    const isFinalQuarter = gameState.year === FINAL_YEAR && gameState.quarter >= FINAL_QUARTER;
    const finalShares = isFinalQuarter ? trailingShares(accounts.unitHistory, accounts.rivalUnitHistory) : null;
    const played = { ...updatedGameState, totalRevenue: (gameState.totalRevenue || 0) + sales.totalRevenue };
    const timeEnd = finalShares
      ? finalResults(played, finalShares, withShares(nextCompetitors, finalShares))
      : undefined;

    return {
      updatedGameState,
      quarterResults: reportQuarter(gameState, turn, next),
      // Anteile zeigen das zuletzt abgeschlossene Quartal (am Ende: das Schlussjahr).
      updatedCompetitors: withShares(nextCompetitors, finalShares ?? standing.shares),
      newCustomChip: setup.newCustomChip ?? undefined,
      newsEvents: setup.newsEvents,
      marketData: next.marketReport,
      gameEndCondition: solvency.triggeredBankruptcy
        ? bankruptcyResults(played, standing.newMarketShare, setup.diff.bankruptcyCashThreshold)
        : timeEnd,
    };
  }
}
