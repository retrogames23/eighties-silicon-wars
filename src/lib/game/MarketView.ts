// Der heutige Markt aus Sicht des Spielers: Grundlage für Werkbank, Testbericht und Preisempfehlung.
// Dieselbe Rechnung wie der Verkauf, mit den Rivalen und ihren Preisen von heute, aber bei normaler
// Konjunktur, ohne Zufall und ohne Ausverkauf.

import { toMarketFirms, rivalsOf } from "@/lib/game/CompetitorAI";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { loyaltyOf } from "@/lib/game/Family";
import {
  awarenessToReach, baseBuyers, MARKET_SEGMENTS, PLAYER_ID, previewSales, usualBuyers,
  type MarketDevice, type MarketFirm, type MarketSegment,
} from "@/lib/game/Market";
import type { GameState } from "@/lib/game/NewGame";
import type { ComputerModel } from "@/types/ComputerModel";

export interface MarketView {
  year: number;
  quarter: number;
  /** Was die Firma mit nur diesem Gerät je Quartal verkaufen würde, wenn alle Käufer sie kennen. */
  units: (device: MarketDevice, id?: string) => number;
  /** Anteil (0..1) der Zielgruppe, der das Gerät kauft, wenn er die Firma kennt. */
  interest: (device: MarketDevice, segment: MarketSegment, id?: string) => number;
  /** Verkäufe je Quartal bei heutiger Bekanntheit, neben den eigenen Geräten, die schon im Handel sind. */
  expectedUnits: (device: MarketDevice, id: string) => number;
}

type ViewState = Pick<GameState, "year" | "quarter" | "company" | "models"> & Partial<GameState>;

const only = (segment: MarketSegment) => ({ gamer: 0, business: 0, workstation: 0, [segment]: 1 });

function viewOf(year: number, quarter: number, player: MarketFirm, rivals: MarketFirm[]): MarketView {
  const firms = [{ ...player, awareness: 1 }, ...rivals];
  const all = previewSales({ year, quarter, firms }, PLAYER_ID);
  const bySegment = Object.fromEntries(MARKET_SEGMENTS.map(s =>
    [s, previewSales({ year, quarter, firms, demand: only(s) }, PLAYER_ID)])) as Record<MarketSegment, typeof all>;
  return {
    year, quarter,
    units: (device, id = "draft") => all([{ id, device }])[id],
    interest: (device, segment, id = "draft") => {
      const buyers = Math.round(baseBuyers(segment, year, quarter));
      return buyers > 0 ? bySegment[segment]([{ id, device }])[id] / buyers : 0;
    },
    expectedUnits: (device, id) =>
      Math.round(player.awareness * all([...player.devices.filter(d => d.id !== id), { id, device }])[id]),
  };
}

export function marketView(g: ViewState): MarketView {
  const { year, quarter, company } = g;
  const difficulty = getDifficultyFromGameState(g);
  const reputation = (s: MarketSegment) => company.segmentReputation?.[s] ?? company.reputation ?? 50;
  const player: MarketFirm = {
    id: PLAYER_ID,
    awareness: awarenessToReach(company.brandAwareness ?? 0),
    reputation: { gamer: reputation("gamer"), business: reputation("business"), workstation: reputation("workstation") },
    image: company.brandImage ?? 0,
    // Großprojekte wirken weiter wie im letzten Quartal.
    pull: g.marketSnapshot?.firms.find(f => f.id === PLAYER_ID)?.pull ?? 1,
    loyalty: loyaltyOf(g.owners, usualBuyers(year, quarter)),
    devices: g.models.filter(m => m.status === "released").map(m => ({ id: m.id, device: m as ComputerModel & MarketDevice })),
  };
  return viewOf(year, quarter, player, toMarketFirms(rivalsOf(g.competitors, difficulty, year, quarter), difficulty, year, quarter));
}

/** Ein Markt, in dem es sonst niemanden gibt. */
export const emptyMarket = (year: number, quarter: number): MarketView =>
  viewOf(year, quarter, { id: PLAYER_ID, awareness: 1, reputation: { gamer: 50, business: 50, workstation: 50 }, devices: [] }, []);
