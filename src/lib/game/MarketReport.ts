// ============================================================================
// MarketReport — was in einem Quartal am Markt tatsächlich verkauft wurde.
// Einzige Quelle für die Marktseite und den Marktkasten der Zeitung.
// ============================================================================

import type { Competitor } from "@/lib/game/GameMechanics";
import { MARKET_SEGMENTS, PLAYER_ID, type MarketInput, type MarketResult, type MarketSegment } from "@/lib/game/Market";

export interface SoldDevice {
  firmId: string;
  firm: string;
  name: string;
  price: number;
  units: number;
}

export interface SegmentReport {
  /** Kaufinteressierte und davon tatsächliche Käufer. */
  buyers: number;
  sold: number;
  /** Durchschnittlich bezahlter Preis (0 ohne Verkäufe). */
  averagePrice: number;
  playerUnits: number;
  bestseller: SoldDevice | null;
}

export interface MarketReport {
  year: number;
  quarter: number;
  /** Umsatz aller Firmen mit Computern. */
  value: number;
  units: number;
  /** Umsatzwachstum gegenüber dem Vorjahresquartal, null im ersten Jahr. */
  growth: number | null;
  segments: Record<MarketSegment, SegmentReport>;
  top: SoldDevice[];
}

export function reportMarket(
  { year, quarter }: Pick<MarketInput, "year" | "quarter">, market: MarketResult,
  player: { name: string }, rivals: Competitor[], playerModels: { id: string; name: string; price: number }[],
  earlier: MarketReport[] = [],
): MarketReport {
  const devices = [
    ...playerModels.map(m => ({ firmId: PLAYER_ID, firm: player.name, name: m.name, price: m.price, sold: market.units[PLAYER_ID][m.id] })),
    ...rivals.flatMap(r => r.models.map(m => ({ firmId: r.id, firm: r.name, name: m.name, price: m.price, sold: market.units[r.id]?.[m.name] }))),
  ].filter(d => d.sold);

  const ranked = (units: (sold: Record<MarketSegment, number>) => number): SoldDevice[] => devices
    .map(({ sold, ...d }) => ({ ...d, units: units(sold) }))
    .filter(d => d.units > 0)
    .sort((a, b) => b.units - a.units);
  const revenue = (list: SoldDevice[]) => list.reduce((s, d) => s + d.units * d.price, 0);
  const count = (list: SoldDevice[]) => list.reduce((s, d) => s + d.units, 0);

  const all = ranked(s => s.gamer + s.business + s.workstation);
  const value = revenue(all);
  const yearAgo = earlier.find(r => r.year === year - 1 && r.quarter === quarter);

  return {
    year, quarter, value, units: count(all),
    growth: yearAgo && yearAgo.value > 0 ? value / yearAgo.value - 1 : null,
    segments: Object.fromEntries(MARKET_SEGMENTS.map(segment => {
      const list = ranked(s => s[segment]);
      const sold = count(list);
      return [segment, {
        buyers: market.buyers[segment], sold,
        averagePrice: sold > 0 ? revenue(list) / sold : 0,
        playerUnits: count(list.filter(d => d.firmId === PLAYER_ID)),
        bestseller: list[0] ?? null,
      }];
    })) as Record<MarketSegment, SegmentReport>,
    top: all.slice(0, 5),
  };
}
