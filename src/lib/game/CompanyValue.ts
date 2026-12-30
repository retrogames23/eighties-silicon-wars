// ============================================================================
// CompanyValue — was eine Firma wert ist. Danach richtet sich, wer gewinnt.
//
//   Firmenwert = (Kasse − Schulden + Lager zum Restpostenpreis + 5 × Gewinn der letzten vier Quartale)
//                × eigener Anteil an der Firma
//
// Dieselbe Rechnung für den Spieler und alle Rivalen, während der Partie und in
// der Schlusswertung. Ein Verlustjahr senkt den Wert nicht zusätzlich: Es steht
// schon in der Kasse.
// ============================================================================

import type { Competitor } from "@/lib/game/GameMechanics";
import { PLAYER_ID } from "@/lib/game/Market";
import { clearanceValue } from "@/lib/game/Production";
import type { VcRound } from "@/types/financing";
import { LoanService } from "@/services/LoanService";

/** So viele Jahresgewinne zahlt ein Käufer zusätzlich zum Vermögen. */
export const PROFIT_MULTIPLE = 5;
export const PROFIT_QUARTERS = 4;

export interface CompanyValue {
  cash: number;
  debt: number;
  /** Erlös, wenn das Lager sofort verramscht würde. */
  stock: number;
  /** Gewinn der letzten vier Quartale (kann negativ sein). */
  yearProfit: number;
  /** Was der Gewinn zum Wert beiträgt. */
  profitValue: number;
  /** Anteil, der nicht an Investoren ging (0..1). */
  ownShare: number;
  total: number;
}

export interface RankedCompany {
  id: string;
  name: string;
  value: number;
  marketShare: number;
  bankrupt: boolean;
}

export const addProfit = (history: number[] | undefined, profit: number): number[] =>
  [...(history ?? []), Math.round(profit)].slice(-PROFIT_QUARTERS);

export function companyValue(input: { cash: number; debt?: number; stock?: number; profitHistory?: number[]; ownShare?: number }): CompanyValue {
  const { cash, debt = 0, stock = 0, profitHistory = [], ownShare = 1 } = input;
  const yearProfit = profitHistory.slice(-PROFIT_QUARTERS).reduce((s, p) => s + p, 0);
  const profitValue = Math.max(0, yearProfit) * PROFIT_MULTIPLE;
  const whole = cash - debt + stock + profitValue;
  return {
    cash, debt, stock, yearProfit, profitValue, ownShare,
    // Ein überschuldetes Unternehmen wird durch Investoren nicht weniger überschuldet.
    total: Math.round(whole > 0 ? whole * ownShare : whole),
  };
}

/** An Investoren abgegebene Anteile in Prozent. */
export const equityGivenAway = (rounds: VcRound[] | undefined): number =>
  (rounds ?? []).filter(r => r.status === "accepted").reduce((s, r) => s + Number(r.offered_equity_pct), 0);

interface PlayerState {
  company: { name: string; cash: number; marketShare?: number };
  loans?: Parameters<typeof LoanService.outstandingDebt>[0];
  vcRounds?: VcRound[];
  models?: Parameters<typeof clearanceValue>[0];
  profitHistory?: number[];
}

export const playerValue = (g: PlayerState): CompanyValue => companyValue({
  cash: g.company.cash,
  debt: LoanService.outstandingDebt(g.loans),
  stock: clearanceValue(g.models),
  profitHistory: g.profitHistory,
  ownShare: Math.max(0, 1 - equityGivenAway(g.vcRounds) / 100),
});

/** Schulden eines Rivalen sind sein Kontominus; pleite heißt wertlos. */
export const rivalValue = (c: Competitor): number =>
  c.status === "bankrupt" ? 0 : companyValue({ cash: c.cash ?? 0, stock: clearanceValue(c.models), profitHistory: c.profitHistory }).total;

/** Alle acht Firmen, die wertvollste zuerst; Pleitefirmen am Ende. */
export function valueRanking(g: PlayerState, competitors: Competitor[]): RankedCompany[] {
  return [
    { id: PLAYER_ID, name: g.company.name, value: playerValue(g).total, marketShare: g.company.marketShare ?? 0, bankrupt: false },
    ...competitors.map(c => ({
      id: c.id, name: c.name, value: rivalValue(c), marketShare: c.marketShare, bankrupt: c.status === "bankrupt",
    })),
  ].sort((a, b) => Number(a.bankrupt) - Number(b.bankrupt) || b.value - a.value);
}
