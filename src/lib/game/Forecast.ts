// ============================================================================
// Forecast — was im nächsten Quartal herauskommt, wenn man jetzt weiterklickt.
//
// Kein eigenes Modell: Die Prognose spielt das echte Quartal durch, einmal mit
// dem ungünstigsten Zufall, einmal mit mittlerem und einmal mit dem günstigsten.
// Alles andere (Rivalen, Konjunktur, Kosten) steht zu Beginn des Quartals fest.
// Der tatsächliche Zufall des Quartals wird dabei nicht verraten.
// ============================================================================

import { GameMechanics } from "@/lib/game/GameMechanics";
import { LUCK_RANGE, PLAYER_ID } from "@/lib/game/Market";

export interface Range {
  low: number;
  expected: number;
  high: number;
}

export interface Forecast {
  year: number;
  quarter: number;
  units: Range;
  revenue: Range;
  /** Veränderung der Kasse. */
  cashFlow: Range;
  /** Kasse am Quartalsende, ohne einen möglichen Notkredit. */
  cash: Range;
  models: { id: string; name: string; units: Range }[];
  /** Laufende Krisen (Schlüssel aus dem Krisenkalender). */
  crises: string[];
  /** Deren Wirkung auf Nachfrage und Bauteilkosten (−0,15 = 15 % weniger). */
  crisisEffect: { demand: number; parts: number };
  /** Pleite (oder Notkredit): sicher, möglich oder ausgeschlossen. */
  failure: "none" | "possible" | "certain";
}

/** null, wenn die Partie schon zu Ende ist. */
export async function forecastQuarter(gameState: any): Promise<Forecast | null> {
  const run = async (own: number, others: number) =>
    (await GameMechanics.processQuarterTurn(gameState, undefined, { luck: id => id === PLAYER_ID ? own : others })).quarterResults;
  const runs = [await run(1 - LUCK_RANGE, 1 + LUCK_RANGE), await run(1, 1), await run(1 + LUCK_RANGE, 1 - LUCK_RANGE)];
  if (!runs[1]) return null;

  const range = (value: (r: any) => number): Range => {
    const values = runs.map(value);
    return { low: Math.min(...values), expected: values[1], high: Math.max(...values) };
  };
  const failed = runs.filter(r => r.bankruptcy || r.emergencyLoanGranted).length;
  return {
    year: gameState.year, quarter: gameState.quarter,
    units: range(r => r.totalUnitsSold),
    revenue: range(r => r.totalRevenue),
    cashFlow: range(r => r.netCashFlow),
    cash: range(r => gameState.company.cash + r.netCashFlow),
    models: runs[1].modelResults.map((m: any, i: number) => ({
      id: m.modelId, name: m.modelName, units: range(r => r.modelResults[i].unitsSold),
    })),
    crises: runs[1].activeCrises,
    crisisEffect: runs[1].crisisEffect,
    failure: failed === 0 ? "none" : failed === runs.length ? "certain" : "possible",
  };
}
