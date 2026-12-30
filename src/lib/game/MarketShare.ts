// ============================================================================
// Marktanteile — eine Definition für Anzeige, Preiskriege, Ruf und Wertung.
// Anzeige und Preiskriege: laufendes Quartal. Ruf und Wertung: letzte vier Quartale.
//
// Verglichen werden immer Stückzahlen DESSELBEN Zeitraums. (Früher: alle seit
// Spielbeginn verkauften Geräte des Spielers gegen ein einzelnes Quartal der
// Rivalen — der Anteil wuchs dadurch auch ohne neue Verkäufe weiter.)
// ============================================================================

import type { Competitor } from "@/lib/game/GameMechanics";

/** Die Schlusswertung umfasst das letzte Geschäftsjahr, nicht ein Einzelquartal. */
export const FINAL_RANKING_QUARTERS = 4;

export interface MarketShares {
  /** 0..100 */
  player: number;
  /** 0..100 je Rivalen-ID */
  rivals: Record<string, number>;
}

function toShares(playerUnits: number, rivalUnits: Record<string, number>): MarketShares {
  const total = playerUnits + Object.values(rivalUnits).reduce((s, u) => s + u, 0);
  const pct = (u: number) => (total > 0 ? (u / total) * 100 : 0);
  return {
    player: pct(playerUnits),
    rivals: Object.fromEntries(Object.entries(rivalUnits).map(([id, u]) => [id, pct(u)])),
  };
}

/** Verkäufe je Rivale, ältestes Quartal zuerst. */
export type RivalUnitHistory = Record<string, number[]>;

const sumLast = (units: number[], n: number) => units.slice(-n).reduce((s, u) => s + u, 0);

/**
 * Anteile über die letzten Quartale. Ältere Spielstände kennen die Verkäufe der
 * Rivalen noch nicht — verglichen wird dann nur, was für alle vorliegt.
 */
export function trailingShares(
  unitHistory: number[], rivalHistory: RivalUnitHistory, quarters: number = FINAL_RANKING_QUARTERS,
): MarketShares {
  const rivals = Object.values(rivalHistory);
  const known = rivals.length === 0 ? 0 : Math.min(quarters, unitHistory.length, ...rivals.map(u => u.length));
  if (known === 0) return toShares(0, {});
  return toShares(
    sumLast(unitHistory, known),
    Object.fromEntries(Object.entries(rivalHistory).map(([id, u]) => [id, sumLast(u, known)])),
  );
}

/** Anteile des letzten Quartals. */
export const quarterShares = (unitHistory: number[], rivalHistory: RivalUnitHistory): MarketShares =>
  trailingShares(unitHistory, rivalHistory, 1);

/** Trägt berechnete Anteile in die Rivalenliste ein. */
export function withShares(competitors: Competitor[], shares: MarketShares): Competitor[] {
  return competitors.map(c => ({ ...c, marketShare: Number((shares.rivals[c.id] ?? 0).toFixed(2)) }));
}
