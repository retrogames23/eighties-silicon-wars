// Schritt 4: Kosten, Kasse, Kredite und Gewinn.
import { EconomyModel } from "@/components/EconomyModel";
import { addProfit } from "@/lib/game/CompanyValue";
import * as LateGame from "@/lib/game/LateGame";
import type { RivalUnitHistory } from "@/lib/game/MarketShare";
import * as Production from "@/lib/game/Production";
import { LoanService } from "@/services/LoanService";
import { ModelStatusGuard } from "@/services/ModelStatusGuard";
import type { ComputerModel } from "@/types/ComputerModel";
import { type TurnState, SEGMENTS } from "./types";
import type { Setup } from "./prepare";
import type { Sales } from "./sell";
import type { Plan } from "./plan";

/** Überziehungszins je Quartal auf ein negatives Konto (20 % p. a.). */
const OVERDRAFT_RATE_PER_QUARTER = 0.05;

export function settleAccounts(gameState: TurnState, setup: Setup, sales: Sales, plan: Plan) {
  const { budget, models, company } = gameState;
  const {
    prevUnitHistory, prevRivalHistory, staff, effectiveBudget, modelsWithObsolescence, help, megaFx,
  } = setup;
  const {
    totalRevenue, totalProductCosts, totalUnitsSold, salesByModelId, competitors, market,
    storageCosts, bigOrder,
  } = sales;
  const { capacityCost, creditUse, shortfall } = plan;

  // Verkäufe der Rivalen aus demselben Markt.
  const soldBy = (firmId: string, deviceId: string) =>
    SEGMENTS.reduce((s, seg) => s + (market.units[firmId]?.[deviceId]?.[seg] ?? 0), 0);
  const competitorsAfterSales = competitors.map(c => ({
    ...c, models: c.models.map(m => ({ ...m, unitsSold: soldBy(c.id, m.name) })),
  }));
  const rivalUnitHistory: RivalUnitHistory = Object.fromEntries(competitorsAfterSales.map(c => [
    c.id,
    [...(prevRivalHistory[c.id] ?? []), c.models.reduce((s, m) => s + m.unitsSold, 0)].slice(-LateGame.WARRANTY_QUARTERS),
  ]));

  const modelsAfterSales = modelsWithObsolescence.map(model => {
    const sales = salesByModelId.get(model.id);
    if (!sales) return model;
    const order = sales.ordered;

    return {
      ...model,
      stock: sales.stock,
      stockCost: sales.stockCost,
      // Eine eigene Menge gilt für ein Quartal, danach wieder die Empfehlung.
      productionPlan: undefined,
      unitsSold: (model.unitsSold || 0) + sales.unitsSold + (order?.delivered ?? 0),
      lifetimeRevenue: (model.lifetimeRevenue || 0) + sales.revenue + (order?.revenue ?? 0),
      lifetimeProfit: (model.lifetimeProfit || 0) + sales.profit + (order?.profit ?? 0),
      lastQuarterUnitsSold: sales.unitsSold,
      lastQuarterPrice: model.price,
      lastQuarterRevenue: sales.revenue,
      lastQuarterProfit: sales.profit,
    };
  });

  // 6. ZENTRALE QUARTALSAUSGABEN (Periodenkosten — exakt EINMAL gebucht!).
  //    Marketing/F&E sind schon im Modell-NetProfit NICHT enthalten,
  //    deshalb hier sauber als Periodenkosten abziehen.
  //    Gehälter skalieren mit der Mitarbeiterzahl (kein doppelter Flat-Posten).
  const inflation = Math.pow(1.03, Math.max(0, gameState.year - 1983));
  // Step-2-Tuning: Garagenfirma 1983 darf nicht an Fixkosten ersticken.
  // $24k/Jahr Basis-Gehalt (vorher $30k) — entspricht eher 80er-Junior-Engineer.
  // Ohne Team zieht nur die Gründerin bzw. der Gründer ein Gehalt.
  const founderSalaryPerQuarter = 6000;
  const employeeCount = Math.max(1, staff.headcount);
  const salaries = staff.headcount > 0 ? staff.totalSalary : Math.round(founderSalaryPerQuarter * inflation);
  // Portfolio-Wartungskosten: $3k/Quartal je aktivem Modell (Support, Lager).
  const activeModelsCount = ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence).length;
  const portfolioMaintenance = Math.round(activeModelsCount * 3000 * inflation);
  // Mindest-Overhead: gesenkt, damit kleine Teams überleben.
  const fixedOverhead = Math.round((10000 + employeeCount * 1000) * inflation);

  // Skalierungskosten (Garantie, Bürokratie, Portfolio-Komplexität).
  const unitHistory: number[] = [...prevUnitHistory, totalUnitsSold].slice(-LateGame.WARRANTY_QUARTERS);
  const scale = LateGame.computeScaleCosts({
    year: gameState.year,
    unitHistory,
    supportBudget: effectiveBudget.support,
    employees: employeeCount,
    activeModels: activeModelsCount,
    periodCostBase: salaries + fixedOverhead + portfolioMaintenance,
  });

  const quarterlyExpenses = {
    productCosts: Math.round(totalProductCosts),
    storage: Math.round(storageCosts),
    marketing: budget.marketing,
    development: budget.development,
    research: budget.research,
    support: budget.support ?? 0,
    salaries,
    portfolioMaintenance,
    fixedOverhead,
    warranty: Math.round(scale.warrantyCost),
    // Vertrieb und Verwaltung: derselbe Anteil am Umsatz wie bei den Rivalen.
    bureaucracy: Math.round(scale.bureaucracyCost + totalRevenue * EconomyModel.ADMIN_SHARE * help.admin),
    portfolioComplexity: scale.portfolioComplexityCost,
    megaProjects: megaFx.buildCost + megaFx.upkeep,
    capacity: capacityCost.total,
    creditInterest: creditUse.interest,
    partsShortfall: shortfall,
    orderPenalty: bigOrder?.penalty ?? 0,
    chipPurchase: Math.max(0, -(gameState.pacts?.payment ?? 0)),
    overdraftInterest: Math.round(Math.max(0, -company.cash) * OVERDRAFT_RATE_PER_QUARTER),
  };
  // Einmaliges Geld für einen Chip: Es liegt in der Kasse, zählt aber nicht als Gewinn, mit dem die Firma weiter rechnen kann.
  const chipFee = Math.max(0, gameState.pacts?.payment ?? 0);
  const totalPeriodExpenses = Object.values(quarterlyExpenses).reduce((sum, exp) => sum + exp, 0) - quarterlyExpenses.productCosts - megaFx.licenseIncome - chipFee;
  const totalExpensesForReporting = Math.round(totalProductCosts + totalPeriodExpenses);

  // 7. Kasse = Umsatz − Herstellung und Versand − Periodenkosten.
  const totalGrossProfit = totalRevenue - quarterlyExpenses.productCosts;
  const totalProfit = totalGrossProfit - totalPeriodExpenses;
  let cashAfterOps = company.cash + totalProfit;

  // 7b. Kreditraten. Nach drei verpassten Raten zieht die Bank die Restschuld ein.
  const loanRun = LoanService.processQuarterPayments(gameState.loans, cashAfterOps);
  const loans = loanRun.loans;
  const loanCashOut = loanRun.totalPaid;
  cashAfterOps -= loanCashOut;
  const outstandingDebt = LoanService.outstandingDebt(loans);
  const netCashFlow = cashAfterOps - company.cash;

  // Gewinn für den Firmenwert, gerechnet wie bei den Rivalen: Neue Geräte wurden
  // schon beim Entwurf bezahlt, Zinsen stecken in den Raten — beides mindert ihn.
  const developmentSpent = (models as ComputerModel[])
    .filter(m => m.revisedAtYear === gameState.year && m.revisedAtQuarter === gameState.quarter)
    .reduce((s, m) => s + (m.developmentCost ?? 0), 0);
  const loanInterest = loanCashOut - (LoanService.outstandingDebt(gameState.loans) - outstandingDebt);
  // Volles Lager ist noch kein Verlust und Abverkauf kein geschenkter Gewinn: Was im
  // Lager dazukommt oder fehlt, zählt mit. Restposten sind schon in der Kasse.
  const stockBookValue = Production.stockValue(modelsAfterSales);
  const stockChange = stockBookValue - (gameState.stockBookValue ?? 0);
  const clearanceIncome = gameState.clearanceIncome ?? 0;
  const profitHistory = addProfit(
    gameState.profitHistory, totalProfit - chipFee - developmentSpent - loanInterest + stockChange + clearanceIncome,
  );

  return {
    rivalUnitHistory, modelsAfterSales, unitHistory, scale, quarterlyExpenses, totalPeriodExpenses,
    totalExpensesForReporting, totalGrossProfit, totalProfit, cashAfterOps, loanRun, loans,
    loanCashOut, outstandingDebt, netCashFlow, developmentSpent, loanInterest, stockBookValue,
    stockChange, clearanceIncome, profitHistory, chipFee,
  };
}

export type Accounts = ReturnType<typeof settleAccounts>;
