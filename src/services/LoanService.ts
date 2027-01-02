// Kredit-Logik einer Partie. Reine Funktionen auf der Kreditliste des
// Spielstands — keine Datenbank, damit Partie und Schulden nie auseinanderlaufen.

import { type Loan, calcQuarterlyAnnuity } from '@/types/financing';
import { newId } from '@/lib/game/Playthrough';

/** Ab so vielen verpassten Raten in Folge stellt die Bank den Kredit fällig. */
export const LOAN_DEFAULTS_UNTIL_CALL = 3;
/** Strafzins je verpasster Rate auf die Restschuld. */
export const LOAN_PENALTY_RATE = 0.05;

export interface LoanQuarterResult {
  loans: Loan[];
  /** Abfluss vom Konto: gezahlte Raten plus fällig gestellte Restschulden. */
  totalPaid: number;
  defaults: number;
  cancellations: number;
  reputationDelta: number;
}

export const LoanService = {
  active(loans: Loan[] | undefined): Loan[] {
    return (loans ?? []).filter(l => l.status === 'active');
  },

  outstandingDebt(loans: Loan[] | undefined): number {
    return this.active(loans).reduce((s, l) => s + Number(l.outstanding_balance), 0);
  },

  /** `id` nur für Kredite aus der Quartalsrechnung: Gleicher Stand, gleiches Ergebnis. */
  create(params: {
    id?: string;
    principal: number; annualRate: number; quartersTotal: number; year: number; quarter: number;
  }): Loan {
    return {
      id: params.id ?? newId('loan'),
      principal: params.principal,
      annual_interest_rate: params.annualRate,
      quarters_total: params.quartersTotal,
      quarters_paid: 0,
      quarterly_payment: Math.round(calcQuarterlyAnnuity(params.principal, params.annualRate, params.quartersTotal)),
      outstanding_balance: params.principal,
      status: 'active',
      consecutive_defaults: 0,
      taken_year: params.year,
      taken_quarter: params.quarter,
    };
  },

  /**
   * Bucht ein Quartal. Eine verpasste Rate kostet Strafzins und Ruf; nach der
   * dritten in Folge wird die GESAMTE Restschuld sofort eingezogen — notfalls
   * ins Minus. Schulden verschwinden nie durch Nichtzahlen.
   */
  processQuarterPayments(loans: Loan[] | undefined, availableCash: number): LoanQuarterResult {
    let cash = availableCash;
    let totalPaid = 0, defaults = 0, cancellations = 0, reputationDelta = 0;

    const next = (loans ?? []).map((loan): Loan => {
      if (loan.status !== 'active') return loan;
      const due = Number(loan.quarterly_payment);
      const balance = Number(loan.outstanding_balance);
      const interest = balance * (Number(loan.annual_interest_rate) / 4);

      if (cash >= due) {
        cash -= due;
        totalPaid += due;
        const newBalance = Math.max(0, balance - Math.max(0, due - interest));
        const quartersPaid = loan.quarters_paid + 1;
        const paidOff = newBalance <= 1 || quartersPaid >= loan.quarters_total;
        return {
          ...loan,
          outstanding_balance: paidOff ? 0 : newBalance,
          quarters_paid: quartersPaid,
          consecutive_defaults: 0,
          status: paidOff ? 'paid_off' : 'active',
        };
      }

      defaults++;
      reputationDelta -= 15;
      const newBalance = balance + interest + balance * LOAN_PENALTY_RATE;
      const missed = loan.consecutive_defaults + 1;
      if (missed >= LOAN_DEFAULTS_UNTIL_CALL) {
        cancellations++;
        reputationDelta -= 30;
        const called = Math.round(newBalance);
        cash -= called;
        totalPaid += called;
        return { ...loan, outstanding_balance: 0, consecutive_defaults: missed, status: 'defaulted' };
      }
      return { ...loan, outstanding_balance: newBalance, consecutive_defaults: missed };
    });

    return { loans: next, totalPaid, defaults, cancellations, reputationDelta };
  },
};
