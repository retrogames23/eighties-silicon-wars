// Finanzierungs-Domain-Types

import type { GoalResult, InvestorGoal, InvestorId } from "@/lib/game/Investors";

export type LoanStatus = 'active' | 'paid_off' | 'defaulted' | 'cancelled';
export type VcRoundStatus = 'in_progress' | 'accepted' | 'rejected';

export interface Loan {
  id: string;
  principal: number;
  annual_interest_rate: number;
  quarters_total: number;
  quarters_paid: number;
  quarterly_payment: number;
  outstanding_balance: number;
  status: LoanStatus;
  consecutive_defaults: number;
  taken_year: number;
  taken_quarter: number;
  created_at: string;
  updated_at: string;
}

export interface VcRound {
  id: string;
  round_number: number;
  /** Anteil beim Einstieg. */
  offered_equity_pct: number;
  /** Heutiger Anteil, Vertrauen (0..100), laufendes Jahresziel und abgerechnete Ziele. */
  investor?: InvestorId;
  stake_pct?: number;
  trust?: number;
  goal?: InvestorGoal;
  results?: GoalResult[];
  /** Für Rückkäufe bezahlt. */
  buyback_paid?: number;
  proposed_valuation: number;
  use_of_funds: string;
  vc_persona: string;
  accepted: boolean | null;
  negotiated_valuation_multiplier: number | null;
  cash_received: number | null;
  feedback: string | null;
  status: VcRoundStatus;
  game_year: number;
  game_quarter: number;
  created_at: string;
  updated_at: string;
}

/** Schlüssel zu financing:loan.refusals */
export type LoanRefusal = 'quarters' | 'reputation' | 'debt' | 'revenue';

export interface LoanOffer {
  maxPrincipal: number;
  annualRate: number;
  quartersOptions: number[];
  eligible: boolean;
  reasons: LoanRefusal[];
  avgQuarterlyRevenue: number;
}

/** Annuität (gleichmäßige Quartalsrate). */
export function calcQuarterlyAnnuity(principal: number, annualRate: number, quartersTotal: number): number {
  const q = annualRate / 4; // quartalszins
  if (q === 0) return principal / quartersTotal;
  return (principal * q) / (1 - Math.pow(1 + q, -quartersTotal));
}

/** Leitzins für gegebenes Jahr (historisch grob, 80er USA). */
export function baseInterestRateForYear(year: number): number {
  if (year <= 1983) return 0.11;
  if (year <= 1986) return 0.09;
  if (year <= 1988) return 0.07;
  return 0.08;
}

/** Reputations-Aufschlag aufs Zinssatz-Basisniveau. */
export function reputationSpread(reputation: number): number {
  if (reputation >= 70) return 0.01;
  if (reputation < 50) return 0.03;
  return 0.02;
}

/** Berechnet Loan-Offer aus Firma + Historie. */
/** Kleinster Kredit, den die Bank vergibt. */
export const MIN_LOAN = 50_000;

export function calculateLoanOffer(
  reputation: number,
  year: number,
  recentQuarterlyRevenues: number[], // letzte bis zu 4 Quartale
  outstandingDebt: number,
): LoanOffer {
  const positiveQuarters = recentQuarterlyRevenues.filter(r => r > 0).length;
  const avg = recentQuarterlyRevenues.length > 0
    ? recentQuarterlyRevenues.reduce((a, b) => a + b, 0) / recentQuarterlyRevenues.length
    : 0;
  const annualRate = baseInterestRateForYear(year) + reputationSpread(reputation);
  const maxPrincipalRaw = Math.max(0, 4 * avg - outstandingDebt * 2);

  const reasons: LoanRefusal[] = [];
  if (positiveQuarters < 2) reasons.push('quarters');
  if (reputation < 30) reasons.push('reputation');
  if (outstandingDebt > avg * 0.5 && avg > 0) reasons.push('debt');
  if (avg <= 0) reasons.push('revenue');

  return {
    maxPrincipal: reasons.length === 0 ? Math.round(maxPrincipalRaw) : 0,
    annualRate,
    quartersOptions: [8, 12, 16],
    eligible: reasons.length === 0 && maxPrincipalRaw > MIN_LOAN,
    reasons,
    avgQuarterlyRevenue: Math.round(avg),
  };
}
