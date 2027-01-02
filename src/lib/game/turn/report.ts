// Schritt 8: Was der Quartalsbericht zeigt.
import * as CapacityRules from "@/lib/game/Capacity";
import * as LateGame from "@/lib/game/LateGame";
import * as Supply from "@/lib/game/Supply";
import type { Next } from "./nextState";
import type { Turn, TurnState } from "./types";

export function reportQuarter(gameState: TurnState, turn: Turn, next: Next) {
  const { company } = gameState;
  const {
    diff, prevUnitHistory, effectiveBudget, activeWorldEvents, demandMultiplier,
    segmentDemandMultiplier, crisisState, parts, activeCrisisKeys, prevPriceWars, megaFx,
    bomMultiplier,
  } = turn.setup;
  const {
    totalRevenue, totalUnitsSold, modelResults, newBrandAwareness, capacity, creditTerms,
    production, market, productionCosts, bigOrder,
  } = turn.sales;
  const {
    marketNext, partsNext, capacityCost, creditUse, recommendedBooking, booking, ordered, built, listMaterial, shortfall,
    supplyOffer, signed,
  } = turn.plan;
  const {
    unitHistory, scale, quarterlyExpenses, totalGrossProfit, totalProfit, loanRun, loanCashOut,
    netCashFlow, developmentSpent, loanInterest, stockBookValue, stockChange, clearanceIncome, chipFee,
  } = turn.accounts;
  const {
    newMarketShare, marketShareChange, newPriceWar, newReputation, reputationChange,
    newSegmentReputation,
  } = turn.standing;
  const { outstandingDebt, triggeredBankruptcy, emergencyLoanGranted } = turn.solvency;
  const { meeting, orderOutcome, pactOutcome, pactEnded } = next;

  return {
    totalRevenue,
    totalProfit,
    totalGrossProfit,
    totalUnitsSold,
    modelResults,
    /** Gelieferter Großauftrag, und wie die Anfrage dieses Quartals ausging. */
    bigOrder, orderOutcome,
    /** Wie ein Abkommen ausging, welcher Vertrag endet, und einmaliges Geld für einen Chip. */
    pactOutcome, pactEnded, chipFee,
    profitMargin: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
    expenses: { ...quarterlyExpenses, loanPayments: loanCashOut },
    licenseIncome: megaFx.licenseIncome,
    netCashFlow,
    cashBefore: company.cash,
    developmentSpent,
    clearanceIncome,
    stock: { value: stockBookValue, change: stockChange },
    production: {
      cost: productionCosts, limitedBy: production.limitedBy,
      credit: { ...creditTerms, ...creditUse },
    },
    capacity: {
      now: capacity, units: CapacityRules.capacityUnits(capacity), ordered,
      used: built, cost: capacityCost,
      /** Fürs nächste Quartal. */
      next: { ...marketNext, funds: Math.max(0, company.cash + netCashFlow + (gameState.operatingCredit ? creditTerms.limit : 0)) },
      booking, recommended: recommendedBooking, limit: CapacityRules.bookingLimit(capacity),
      payback: CapacityRules.linePayback(
        capacity, unitHistory, listMaterial * production.partsIndex, gameState.year,
      ),
    },
    supply: {
      market: parts, contract: gameState.supply ?? null, shortfall,
      /** Preisindex dieser Produktion samt eigener Chipfabrik (für Kosten und Preisempfehlung). */
      index: production.partsIndex, costFactor: production.partsIndex * megaFx.bomMultiplier,
      available: Supply.partsAvailable(gameState.supply, parts, prevUnitHistory), next: partsNext,
      offer: supplyOffer, advice: Supply.contractAdvice(parts), canSign: listMaterial > 0 && Supply.canSign(gameState.supply),
      material: Math.round(listMaterial), signed: signed?.units ?? null,
      recommended: Supply.recommendContract(prevUnitHistory, parts), limit: Supply.contractLimit(prevUnitHistory),
    },
    /** Vorquartal zum Vergleich; fehlt im ersten Quartal. */
    previous: company.lastQuarterExpenses && {
      revenue: company.quarterlyRevenue ?? 0,
      licenseIncome: company.lastQuarterLicenseIncome ?? 0,
      expenses: company.lastQuarterExpenses,
      netCashFlow: company.lastQuarterNetCashFlow ?? 0,
    },
    marketShare: newMarketShare,
    marketShareChange,
    reputation: newReputation,
    reputationChange,
    marketEventMultipliers: { bomMultiplier, demandMultiplier, segmentDemandMultiplier },
    activeCrises: activeCrisisKeys,
    crisisEffect: { demand: crisisState.demandMultiplier - 1, parts: crisisState.bomMultiplier - 1, supply: crisisState.supplyShare - 1 },
    activeWorldEvents,
    effectiveBudget,
    segmentReputation: newSegmentReputation,
    brandAwareness: newBrandAwareness,
    market: { buyers: market.buyers, undecided: market.undecided },

    loanInfo: { paid: loanCashOut, interest: loanInterest, defaults: loanRun.defaults, called: loanRun.cancellations, outstandingDebt },
    investorGoals: meeting,
    emergencyLoanGranted,
    bankruptcy: triggeredBankruptcy,
    lateGame: {
      scale,
      licenseIncome: megaFx.licenseIncome,
      activeDisruptions: diff.rivalsFightBack ? LateGame.activeDisruptions(gameState.year, gameState.quarter) : [],
      activePriceWars: LateGame.activePriceWars(prevPriceWars, gameState.year, gameState.quarter),
      newPriceWar,
    },
  };
}
