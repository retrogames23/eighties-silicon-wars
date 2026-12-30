// ============================================================================
// OperatingCredit — der Betriebskredit für die Produktion.
//
// Die Bank streckt vor, was für die Produktion fehlt, höchstens den halben
// Quartalsumsatz plus das halbe Lager, abzüglich offener Kredite. Am Quartalsende
// geht der Betrag aus den Einnahmen zurück; es bleiben die Zinsen für ein Quartal.
// Dieselbe Rechnung für den Spieler und alle Rivalen. Reine Funktionen.
// ============================================================================

import { baseInterestRateForYear, reputationSpread } from "@/types/financing";

export const REVENUE_SHARE = 0.5;
export const STOCK_SHARE = 0.5;
/** Aufschlag gegenüber einem Bankkredit mit fester Laufzeit. */
const EXTRA_RATE = 0.03;

const average = (values: number[]) => values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;

export function creditLimit({ revenues, stock, debt = 0 }: { revenues: number[]; stock: number; debt?: number }): number {
  return Math.round(Math.max(0, average(revenues.slice(-4)) * REVENUE_SHARE + stock * STOCK_SHARE - debt));
}

export const creditRate = (year: number, reputation: number): number =>
  baseInterestRateForYear(year) + reputationSpread(reputation) + EXTRA_RATE;

/** Was die Bank für diese Produktion vorstreckt und was das kostet. */
export function drawCredit(productionCost: number, cash: number, rate: number) {
  const drawn = Math.max(0, productionCost - Math.max(0, cash));
  return { drawn, interest: Math.round(drawn * rate / 4) };
}
