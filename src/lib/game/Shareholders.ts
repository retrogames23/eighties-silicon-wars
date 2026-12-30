// Wer wie viel an der Firma hält, wie sehr die Investoren vertrauen und was sie erlauben.

import type { InvestorId } from "@/lib/game/Investors";
import type { VcRound } from "@/types/financing";

export const START_TRUST = 50;
/** Mehr als so viel Prozent in fremder Hand: Große Ausgaben brauchen Zustimmung. */
export const MAJORITY = 50;
/** Ab diesem Vertrauen stimmen die Investoren zu. */
export const APPROVAL_TRUST = 50;

export const accepted = (rounds: VcRound[] | undefined): VcRound[] => (rounds ?? []).filter(r => r.status === "accepted");

/** Heutiger Anteil: Er ändert sich durch Jahresziele und Rückkauf. */
export const stakeOf = (r: VcRound): number => Number(r.stake_pct ?? r.offered_equity_pct);
export const trustOf = (r: VcRound): number => r.trust ?? START_TRUST;

/** Ab diesem Anteil bringt sich ein Investor ein; erreichte Ziele drücken ihn nie darunter. */
export const ACTIVE_STAKE = 5;

/** Was die Investoren außer Geld mitbringen. */
export interface InvestorHelp {
  /** Zugkraft der Geräte (Handelskontakte). */
  pull: number;
  /** Teilekosten (Chiphersteller). */
  parts: number;
  /** Vertrieb und Verwaltung. */
  admin: number;
}
export const HELP: Record<InvestorId, Partial<InvestorHelp>> = {
  charles: { admin: 0.86 }, veronica: { pull: 1.08 }, hiroshi: { parts: 0.94 },
};
const ORDER: InvestorId[] = ["charles", "veronica", "hiroshi"];

/** Ältere Spielstände kennen nur die Nummer der Runde. */
export const investorOf = (r: VcRound): InvestorId => r.investor ?? ORDER[(Math.max(1, r.round_number) - 1) % ORDER.length];

export function investorHelp(rounds: VcRound[] | undefined): InvestorHelp {
  const help: InvestorHelp = { pull: 1, parts: 1, admin: 1 };
  for (const r of accepted(rounds)) {
    if (stakeOf(r) < ACTIVE_STAKE) continue;
    const own = HELP[investorOf(r)];
    for (const k of ["pull", "parts", "admin"] as const) help[k] *= own[k] ?? 1;
  }
  return help;
}

/** Investoren, die noch Anteile halten. */
export const shareholders = (rounds: VcRound[] | undefined): VcRound[] => accepted(rounds).filter(r => stakeOf(r) > 0);

/** An Investoren abgegebene Anteile in Prozent. */
export const equityGivenAway = (rounds: VcRound[] | undefined): number =>
  shareholders(rounds).reduce((s, r) => s + stakeOf(r), 0);

/** Vertrauen aller Investoren, gewichtet nach Anteil. */
export function averageTrust(rounds: VcRound[] | undefined): number {
  const total = equityGivenAway(rounds);
  return total === 0 ? START_TRUST : shareholders(rounds).reduce((s, r) => s + trustOf(r) * stakeOf(r), 0) / total;
}

export const lostMajority = (rounds: VcRound[] | undefined): boolean => equityGivenAway(rounds) > MAJORITY;

/** Dürfen eigene Montagelinien und Großprojekte begonnen werden? */
export const investorsApprove = (rounds: VcRound[] | undefined): boolean =>
  !lostMajority(rounds) || averageTrust(rounds) >= APPROVAL_TRUST;
