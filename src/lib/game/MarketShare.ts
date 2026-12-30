// ============================================================================
// Marktanteile — eine Definition für Anzeige, Preiskriege, Ruf und Wertung.
// Anzeige und Preiskriege: laufendes Quartal. Ruf und Wertung: letzte vier Quartale.
//
// Verglichen werden immer Stückzahlen DESSELBEN Zeitraums. (Früher: alle seit
// Spielbeginn verkauften Geräte des Spielers gegen ein einzelnes Quartal der
// Rivalen — der Anteil wuchs dadurch auch ohne neue Verkäufe weiter.)
// ============================================================================

import type { Competitor } from "@/lib/game/GameMechanics";
import type { DifficultyProfile } from "@/lib/game/Difficulty";
import { getCompetitorsAt } from "@/lib/game/CompetitorAI";

/** Die Schlusswertung umfasst das letzte Geschäftsjahr, nicht ein Einzelquartal. */
export const FINAL_RANKING_QUARTERS = 4;

export interface MarketShares {
  /** 0..100 */
  player: number;
  /** 0..100 je Rivalen-ID */
  rivals: Record<string, number>;
}

function unitsByRival(competitors: Competitor[]): Record<string, number> {
  return Object.fromEntries(competitors.map(c => [c.id, c.models.reduce((s, m) => s + m.unitsSold, 0)]));
}

function toShares(playerUnits: number, rivalUnits: Record<string, number>): MarketShares {
  const total = playerUnits + Object.values(rivalUnits).reduce((s, u) => s + u, 0);
  const pct = (u: number) => (total > 0 ? (u / total) * 100 : 0);
  return {
    player: pct(playerUnits),
    rivals: Object.fromEntries(Object.entries(rivalUnits).map(([id, u]) => [id, pct(u)])),
  };
}

/** Anteile eines Quartals. */
export function quarterShares(playerUnits: number, competitors: Competitor[]): MarketShares {
  return toShares(playerUnits, unitsByRival(competitors));
}

/** Anteile über die letzten Quartale bis einschließlich (year, quarter). */
export function trailingShares(
  unitHistory: number[], profile: DifficultyProfile, year: number, quarter: number,
  quarters: number = FINAL_RANKING_QUARTERS,
): MarketShares {
  const playerUnits = unitHistory.slice(-quarters).reduce((s, u) => s + u, 0);
  const rivalUnits: Record<string, number> = {};
  for (let back = 0; back < quarters; back++) {
    const idx = year * 4 + (quarter - 1) - back;
    if (idx < 1983 * 4) break;
    const units = unitsByRival(getCompetitorsAt(profile, Math.floor(idx / 4), (idx % 4) + 1));
    for (const [id, u] of Object.entries(units)) rivalUnits[id] = (rivalUnits[id] ?? 0) + u;
  }
  return toShares(playerUnits, rivalUnits);
}

/** Trägt berechnete Anteile in die Rivalenliste ein. */
export function withShares(competitors: Competitor[], shares: MarketShares): Competitor[] {
  return competitors.map(c => ({ ...c, marketShare: Number((shares.rivals[c.id] ?? 0).toFixed(2)) }));
}
