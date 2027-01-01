// Schritt 7: Spielstand nach dem Quartal, samt Entscheidungen der Rivalen und Hauptversammlung.
import { advanceOrders } from "@/lib/game/BigOrders";
import * as CapacityRules from "@/lib/game/Capacity";
import { advanceOwners, familyOf } from "@/lib/game/Family";
import { annualMeeting, type GoalResult } from "@/lib/game/Investors";
import * as Market from "@/lib/game/Market";
import { reportMarket } from "@/lib/game/MarketReport";
import { runRivalTurn } from "@/lib/game/RivalTurn";
import { snapshotOf } from "@/lib/game/SalesAnalysis";
import * as Supply from "@/lib/game/Supply";
import { StaffService } from "@/services/StaffService";
import type { Turn, TurnState } from "./types";

export function nextState(gameState: TurnState, turn: Turn) {
  const { company } = gameState;
  const {
    diff, team, staff, totalResearchSpent, newCustomChip, parts, prevPriceWars, megaRun, megaFx,
  } = turn.setup;
  const {
    totalRevenue, relevantModels, newBrandAwareness, competitors, capacity, firms, marketInput,
    market, bigOrder,
  } = turn.sales;
  const { booking, signed } = turn.plan;
  const {
    rivalUnitHistory, modelsAfterSales, unitHistory, scale, quarterlyExpenses,
    totalExpensesForReporting, totalProfit, loanCashOut, netCashFlow, stockBookValue, stockChange,
    profitHistory,
  } = turn.accounts;
  const { newMarketShare, newPriceWar, newReputation, newSegmentReputation } = turn.standing;
  const { loans, cashAfterOps, outstandingDebt, emergencyLoanGranted } = turn.solvency;

  // 8c. Rivalen rechnen ab und entscheiden fürs nächste Quartal.
  const priceWars = [...prevPriceWars, ...(newPriceWar ? [newPriceWar] : [])].slice(-6);
  const { bigOrders, outcome, rivalOrder } = advanceOrders({ ...gameState, competitors }, unitHistory);
  const nextCompetitors = runRivalTurn({
    rivals: competitors, firms, market, profile: diff, year: gameState.year, quarter: gameState.quarter,
    parts, demand: marketInput.demand, priceWars, priceWarDampen: megaFx.priceWarDampen,
    unitHistory: rivalUnitHistory,
  }).map(c => c.id === rivalOrder?.rival && c.status !== "bankrupt" ? { ...c, bigOrder: { units: rivalOrder.units, price: rivalOrder.price, cost: rivalOrder.cost } } : c);

  // 8d. Nachvollziehbarkeit: Marktbericht und Markt dieses Quartals (Auswertung: SalesAnalysis.ts).
  const marketReport = reportMarket(marketInput, market, { ...company, id: Market.PLAYER_ID }, competitors, relevantModels, gameState.marketReports);
  const marketSnapshot = snapshotOf(marketInput);

  // 9. Aktualisierter Spielzustand
  const updatedGameState = {
    ...gameState,
    models: modelsAfterSales,
    revenueHistory: [...(gameState.revenueHistory ?? []), totalRevenue].slice(-4),
    staff: StaffService.afterPayday(team, cashAfterOps >= 0),
    loans,
    customChips: newCustomChip
      ? [...(gameState.customChips ?? []), newCustomChip]
      : (gameState.customChips ?? []),
    totalResearchSpent: totalResearchSpent,
    // Notkredit-Marker: einmal pro Partie. Persistiert auch über Save-Loads.
    emergencyLoanUsed: gameState.emergencyLoanUsed || emergencyLoanGranted,
    unitHistory,
    rivalUnitHistory,
    owners: advanceOwners(gameState.owners, relevantModels.map(m => ({ family: familyOf(m), units: market.units[Market.PLAYER_ID][m.id] }))),
    profitHistory,
    stockBookValue,
    clearanceIncome: 0,
    capacity: CapacityRules.advanceCapacity(capacity, booking),
    capacityPlan: undefined,
    supply: Supply.advanceContract(gameState.supply, signed),
    supplyPlan: undefined,
    bigOrders,
    marketReports: [...(gameState.marketReports ?? []), marketReport].slice(-4),
    marketSnapshot,
    lastSupportCoverage: scale.supportCoverage,
    megaProjects: megaRun.next,
    priceWars,
    competitors: nextCompetitors,
    company: {
      ...company,
      employees: staff.headcount,
      cash: cashAfterOps,
      marketShare: newMarketShare,
      reputation: newReputation,
      brandAwareness: newBrandAwareness,
      segmentReputation: newSegmentReputation,
      brandImage: Market.nextImage(company.brandImage ?? 0, firms.find(f => f.id === Market.PLAYER_ID)!.devices, market.units[Market.PLAYER_ID], gameState.year, gameState.quarter),

      outstandingDebt,
      monthlyIncome: Math.round(totalRevenue / 3),
      monthlyExpenses: Math.round((totalExpensesForReporting + loanCashOut) / 3),
      quarterlyProfit: totalProfit,
      quarterlyRevenue: totalRevenue,
      orderIncome: bigOrder?.revenue ?? 0,
      lastQuarterExpenses: { ...quarterlyExpenses, loanPayments: loanCashOut },
      lastQuarterCostOfSales: Math.round(quarterlyExpenses.productCosts - stockChange),
      lastQuarterNetCashFlow: netCashFlow,
      lastQuarterLicenseIncome: megaFx.licenseIncome,
    },
  };

  // 10. Hauptversammlung: Jahresziele der Investoren abrechnen und neue setzen.
  let meeting: GoalResult[] = [];
  if (gameState.quarter === 4) {
    const held = annualMeeting(updatedGameState);
    updatedGameState.vcRounds = held.vcRounds;
    meeting = held.results;
  }

  return { nextCompetitors, updatedGameState, marketReport, meeting, orderOutcome: outcome };
}

export type Next = ReturnType<typeof nextState>;
