// Schritt 5: Marktanteil, Ruf und Preiskriege.
import { clampReputationDelta } from "@/lib/game/AntiExploit";
import { REPUTATION } from "@/lib/game/BigOrders";
import * as LateGame from "@/lib/game/LateGame";
import * as Market from "@/lib/game/Market";
import { quarterShares, trailingShares } from "@/lib/game/MarketShare";
import type { Competitor } from "@/lib/game/types";
import { type TurnState, SEGMENTS } from "./types";
import type { Setup } from "./prepare";
import type { Sales } from "./sell";
import type { Accounts } from "./settle";

/** Ruf, auf den sich eine Firma einpendelt, die einfach ordentlich Geräte verkauft. */
const EVERYDAY_REPUTATION = 70;

export function updateStanding(gameState: TurnState, setup: Setup, sales: Sales, accounts: Accounts) {
  const { company } = gameState;
  const { diff, prevUnitHistory, prevRivalHistory, prevPriceWars, prevSegmentReputation } = setup;
  const { modelResults, segmentUnits, relevantModels, competitors, market, bigOrder } = sales;
  const { rivalUnitHistory, unitHistory, scale, loanRun } = accounts;

  // 8. Marktanteil und Reputation Updates (inkl. Kredit-Default-Schaden).
  const shares = quarterShares(unitHistory, rivalUnitHistory);
  const newMarketShare = shares.player;
  const marketShareChange = newMarketShare - (company.marketShare || 0);
  // Der Ruf folgt dem Anteil der letzten vier Quartale: Ein Einzelquartal
  // schwankt schon durch Saison und Produktstarts der Rivalen zu stark.
  // Spielstände von vor dem gemeinsamen Markt haben keinen Vergleichswert.
  const comparable = prevUnitHistory.length === 0 || competitors.every(c => prevRivalHistory[c.id]);
  const yearShareChange = !comparable ? 0 : trailingShares(unitHistory, rivalUnitHistory).player
    - trailingShares(prevUnitHistory, prevRivalHistory).player;

  // Anti-Exploit: Per-Quartal-Cap auf Reputations-Änderung (kein Snowball aus Mega-Quartal).
  const baseRepDelta = (modelResults.length > 0 ? 2 * (EVERYDAY_REPUTATION - company.reputation) / (EVERYDAY_REPUTATION - 50) : -1) + yearShareChange + loanRun.reputationDelta + scale.reputationDelta
    - Math.max(0, ...relevantModels.map(m => Market.priceHikeAnger(m.lastQuarterPrice, m.price)));
  // Preiskriege führt der stärkste Rivale der Zielgruppe — solange er sie sich leisten kann.
  const segmentLeaders = Object.fromEntries(SEGMENTS.map(seg => {
    const units = (c: Competitor) => Object.values(market.units[c.id] ?? {}).reduce((s, u) => s + u[seg], 0);
    const leader = competitors.filter(c => c.status !== 'bankrupt' && (c.cash ?? 0) > 1_000_000 && units(c) > 0)
      .sort((a, b) => units(b) - units(a))[0];
    return [seg, leader?.id];
  }));
  const newPriceWar = LateGame.maybeStartPriceWar(
    gameState.year, gameState.quarter, diff.rivalsFightBack, newMarketShare,
    segmentUnits as Record<'gamer' | 'business' | 'workstation', number>, prevPriceWars,
    segmentLeaders,
  );
  const cappedRepDelta = clampReputationDelta(baseRepDelta);
  const newReputation = Math.min(100, Math.max(0, company.reputation + cappedRepDelta));
  const reputationChange = newReputation - company.reputation;

  // 8a-2. Segment-Reputation: wo verkauft wurde, wächst die Markenbindung,
  //       wo nichts läuft, verblasst sie langsam Richtung globaler Reputation.
  const totalSegUnits = SEGMENTS.reduce((s, seg) => s + segmentUnits[seg], 0);
  const newSegmentReputation: Record<string, number> = {};
  for (const seg of SEGMENTS) {
    const prev = prevSegmentReputation[seg];
    const share = totalSegUnits > 0 ? segmentUnits[seg] / totalSegUnits : 0;
    // Fokus-Bonus (bis +4), sonst Drift Richtung globaler Reputation.
    const gain = share * 4 * (cappedRepDelta >= 0 ? 1 : 0.3);
    const drift = (newReputation - prev) * 0.15;
    // Ein Großauftrag spricht sich in der Zielgruppe herum.
    const order = bigOrder?.segment !== seg ? 0
      : bigOrder.delivered >= bigOrder.units ? REPUTATION.kept : REPUTATION.broken * (1 - bigOrder.delivered / bigOrder.units);
    newSegmentReputation[seg] = Math.max(0, Math.min(100, prev + gain + drift + order - (share === 0 ? 0.5 : 0)));
  }

  return {
    shares, newMarketShare, marketShareChange, newPriceWar, newReputation, reputationChange,
    newSegmentReputation,
  };
}

export type Standing = ReturnType<typeof updateStanding>;
