// Schritt 6: Bankrott oder Notkredit.
import { LoanService } from "@/services/LoanService";
import type { TurnState } from "./types";
import type { Setup } from "./prepare";
import type { Accounts } from "./settle";

export function checkSolvency(gameState: TurnState, setup: Setup, accounts: Accounts) {
  const { diff } = setup;
  let { cashAfterOps, outstandingDebt, loans } = accounts;
  const { totalPeriodExpenses } = accounts;

  // 8b. Bankrott-Check je nach Schwierigkeit.
  //  - easy/hard: sofortiges Game Over wenn cash unter Schwelle.
  //  - normal: einmaliger Pflicht-Notkredit, danach Game Over beim zweiten Mal.
  //  Zusätzlich: technische Insolvenz über die Nettoposition (Cash − Schulden).
  let triggeredBankruptcy = false;
  let emergencyLoanGranted = false;
  const netWorth = cashAfterOps - outstandingDebt;
  if (cashAfterOps < diff.bankruptcyCashThreshold || netWorth < diff.bankruptcyNetWorthThreshold) {
    const alreadyTookEmergency = !!gameState.emergencyLoanUsed;
    const canTakeEmergency =
      diff.bankruptcyMode === "emergency_loan_then_game_over" &&
      !alreadyTookEmergency &&
      diff.emergencyLoanMaxAmount > 0 &&
      netWorth >= diff.bankruptcyNetWorthThreshold;

    if (canTakeEmergency) {
      // Kreditsumme deckt das echte Loch plus Puffer für zwei Quartale
      // Fixkosten — ein Notkredit darf nicht in den Folge-Bankrott führen.
      const gap = Math.max(0, -cashAfterOps);
      const buffer = Math.max(250_000, totalPeriodExpenses * 2);
      const principal = Math.round(
        Math.min(diff.emergencyLoanMaxAmount, Math.max(diff.emergencyLoanAmount, gap + buffer)),
      );
      cashAfterOps += principal;
      emergencyLoanGranted = true;
      loans = [...loans, LoanService.create({
        id: `loan-emergency-${gameState.year}-${gameState.quarter}`,
        principal,
        annualRate: diff.emergencyLoanInterest,
        quartersTotal: diff.emergencyLoanQuarters,
        year: gameState.year,
        quarter: gameState.quarter,
      })];
      outstandingDebt = LoanService.outstandingDebt(loans);
    } else {
      triggeredBankruptcy = true;
    }
  }

  return { cashAfterOps, outstandingDebt, loans, triggeredBankruptcy, emergencyLoanGranted };
}

export type Solvency = ReturnType<typeof checkSolvency>;
