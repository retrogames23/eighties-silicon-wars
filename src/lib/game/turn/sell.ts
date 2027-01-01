// Schritt 2: Rivalen und Spieler produzieren und verkaufen auf einem gemeinsamen Markt.
import { EconomyModel } from "@/components/EconomyModel";
import { PENALTY, supplierOf, type OrderResult, type OrderTerms } from "@/lib/game/BigOrders";
import * as CapacityRules from "@/lib/game/Capacity";
import { rivalsOf, toMarketFirms } from "@/lib/game/CompetitorAI";
import { loyaltyOf } from "@/lib/game/Family";
import * as Market from "@/lib/game/Market";
import type { MarketInput } from "@/lib/game/Market";
import * as Credit from "@/lib/game/OperatingCredit";
import * as Production from "@/lib/game/Production";
import { rivalsAfterAds, rivalsAfterProduction } from "@/lib/game/RivalTurn";
import * as Supply from "@/lib/game/Supply";
import type { Competitor } from "@/lib/game/types";
import { LoanService } from "@/services/LoanService";
import { ModelStatusGuard } from "@/services/ModelStatusGuard";
import { type TurnState, SEGMENTS } from "./types";
import type { Setup } from "./prepare";

/** Werbe-Budget, das halb so stark wirkt wie höchstens möglich (1983er $). */
const AD_HALF_EFFECT = 90_000;

/** Abrechnung eines Großauftrags; `cost` je Gerät samt Versand. */
function settleOrder(o: OrderTerms, delivered: number, cost: number) {
  const revenue = delivered * o.price, penalty = Math.round((o.units - delivered) * o.price * PENALTY);
  return { delivered, revenue, penalty, profit: Math.round(revenue * (1 - EconomyModel.ADMIN_SHARE) - delivered * cost - penalty) };
}

export function sellQuarter(gameState: TurnState, setup: Setup, luck?: (firmId: string) => number) {
  const { models, company } = gameState;
  const {
    diff, prevUnitHistory, prevRivalHistory, effectiveBudget, modelsWithObsolescence,
    demandMultiplier, segmentDemandMultiplier, parts, megaFx, rngSeed, prevSegmentReputation,
  } = setup;

  let totalRevenue = 0;
  let totalProductCosts = 0;
  let totalUnitsSold = 0;
  const modelResults: any[] = [];
  const salesByModelId = new Map<string, { unitsSold: number; revenue: number; profit: number; stock: number; stockCost: number; ordered: OrderResult | null }>();
  const segmentUnits: Record<string, number> = { gamer: 0, business: 0, workstation: 0 };
  // 5e. Ein gemeinsamer Markt: Käufer wählen zwischen allen Geräten und dem Nichtkauf.
  const relevantModels = ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence);

  // Werbung wirkt noch im selben Quartal auf die Bekanntheit.
  const buyersNow = SEGMENTS.reduce((s, seg) => s + Market.baseBuyers(seg, gameState.year, gameState.quarter), 0);
  const newBrandAwareness = Market.nextAwareness({
    points: company.brandAwareness ?? 0,
    marketing: effectiveBudget.marketing,
    halfEffectBudget: AD_HALF_EFFECT * EconomyModel.getInflationFactor(gameState.year),
    buyersShare: (prevUnitHistory.at(-1) ?? 0) / buyersNow,
  });

  const advertised: Competitor[] = rivalsAfterAds(
    rivalsOf(gameState.competitors, diff, gameState.year, gameState.quarter),
    buyersNow, prevRivalHistory, gameState.year,
  );
  const playerFirm = {
    id: Market.PLAYER_ID,
    awareness: Market.awarenessToReach(newBrandAwareness),
    reputation: prevSegmentReputation as Record<typeof SEGMENTS[number], number>,
    image: company.brandImage ?? 0,
    pull: megaFx.pullMultiplier,
    loyalty: loyaltyOf(gameState.owners, Market.usualBuyers(gameState.year, gameState.quarter)),
    devices: relevantModels.map(m => ({ id: m.id, device: m })),
  };
  const wantedInput: MarketInput = {
    year: gameState.year,
    quarter: gameState.quarter,
    seed: rngSeed,
    demand: Object.fromEntries(SEGMENTS.map(seg =>
      [seg, demandMultiplier * (segmentDemandMultiplier[seg] ?? 1)])) as Record<typeof SEGMENTS[number], number>,
    firms: [playerFirm, ...toMarketFirms(advertised, diff, gameState.year, gameState.quarter)],
    luck: luck,
  };
  const ownUnits = (result: Market.MarketResult, id: string) =>
    SEGMENTS.reduce((s, seg) => s + result.units[Market.PLAYER_ID][id][seg], 0);

  // 5f. Produktion: bestellt und bezahlt, bevor sich zeigt, wie viele kaufen.
  //     Die Empfehlung rechnet mit mittlerem Zufall und verrät den echten nicht.
  // Rivalen haben ihre Mengen schon im Vorquartal festgelegt und zahlen wie der Spieler vorab.
  const competitors = rivalsAfterProduction(
    advertised, Market.resolveMarket({ ...wantedInput, luck: () => 1 }), gameState.year, gameState.quarter,
    parts, prevRivalHistory,
  );
  const demandInput: MarketInput = {
    ...wantedInput, firms: [playerFirm, ...toMarketFirms(competitors, diff, gameState.year, gameState.quarter)],
  };
  const expected = Market.resolveMarket({ ...demandInput, luck: () => 1 });
  // Ein Großauftrag geht vor: erst aus dem Lager, der Rest wird zuerst gebaut.
  const due = gameState.bigOrders?.due;
  const supplier = due ? supplierOf(relevantModels, due) : null;
  const orders = relevantModels.map(m => {
    const fromStock = m === supplier ? Math.min(due.units, Production.stockOf(m)) : 0;
    const promised = m === supplier ? due.units - fromStock : 0;
    const recommended = Production.recommendQuantity(ownUnits(expected, m.id), Production.stockOf(m) - fromStock);
    return {
      id: m.id, recommended, promised, wanted: (m.productionPlan ?? recommended) + promised,
      material: EconomyModel.calculateBOMCostsWithDecay(m, gameState.year, gameState.quarter, megaFx.bomMultiplier),
    };
  });
  const capacity = CapacityRules.capacityOf(gameState);
  const creditTerms = {
    limit: Credit.creditLimit({
      revenues: gameState.revenueHistory ?? [], stock: Production.stockValue(models),
      debt: LoanService.outstandingDebt(gameState.loans),
    }),
    rate: Credit.creditRate(gameState.year, company.reputation),
  };
  const production = Production.planProduction(
    orders, company.cash + (gameState.operatingCredit ? creditTerms.limit : 0),
    { units: CapacityRules.capacityUnits(capacity), lineUnits: CapacityRules.lineUnits(capacity) },
    {
      units: Supply.partsAvailable(gameState.supply, parts, prevUnitHistory),
      indexAt: units => Supply.averageIndex(gameState.supply, parts.index, units),
    },
  );
  const surcharge = Production.unitCostAt(1, production.contractShare);
  const unitCost = (material: number) => material * production.partsIndex * surcharge;

  const delivered = supplier ? Math.min(due.units, Production.stockOf(supplier) + production.units.get(supplier.id)!) : 0;
  const orderUnits = (id: string) => id === supplier?.id ? delivered : 0;

  const firms = demandInput.firms.map(f => f.id !== Market.PLAYER_ID ? f : {
    ...f, devices: relevantModels.map(m => ({ id: m.id, device: m, stock: Production.stockOf(m) + production.units.get(m.id)! - orderUnits(m.id) })),
  });
  const marketInput: MarketInput = { ...demandInput, firms };
  const market = Market.resolveMarket(marketInput);
  const demanded = Market.resolveMarket(demandInput);

  let bigOrder: OrderResult | null = due ? { ...due, device: null, ...settleOrder(due, 0, 0) } : null;
  let storageCosts = 0;
  let productionCosts = 0;
  for (const model of relevantModels) {
    const { recommended, wanted, material } = orders.find(o => o.id === model.id)!;
    const cost = unitCost(material);
    const produced = production.units.get(model.id)!;
    const segmentSales = market.units[Market.PLAYER_ID][model.id];
    const unitsSold = ownUnits(market, model.id);
    const settled = Production.settleStock({
      stock: Production.stockOf(model), stockCost: model.stockCost ?? 0, produced, cost, sold: unitsSold + orderUnits(model.id),
    });
    const breakdown = EconomyModel.calculateProfitBreakdown(
      model, unitsSold, settled.averageCost / surcharge, effectiveBudget.marketing, gameState.year,
      surcharge - 1,
    );

    if (model === supplier) {
      bigOrder = { ...due, device: model.displayName || model.name, ...settleOrder(due, delivered, settled.averageCost + EconomyModel.shippingCost(gameState.year)) };
      totalRevenue += bigOrder!.revenue;
      totalProductCosts += delivered * EconomyModel.shippingCost(gameState.year);
    }
    totalRevenue += breakdown.revenue;
    productionCosts += produced * cost;
    storageCosts += settled.storage;
    // Kasse: Die ganze Produktion ist bezahlt, der Versand nur für Verkauftes.
    totalProductCosts += produced * cost + unitsSold * EconomyModel.shippingCost(gameState.year);
    totalUnitsSold += unitsSold;
    for (const seg of SEGMENTS) segmentUnits[seg] += segmentSales[seg];

    const sales = {
      unitsSold, revenue: breakdown.revenue, profit: breakdown.netProfit - settled.writeDown,
      stock: settled.left, stockCost: settled.stockCost,
    };
    salesByModelId.set(model.id, { ...sales, ordered: model === supplier ? bigOrder : null });
    modelResults.push({
      modelId: model.id,
      modelName: model.name,
      ...sales,
      price: model.price,
      profitBreakdown: breakdown,
      segmentUnits: segmentSales,
      stockBefore: Production.stockOf(model), recommended, wanted, produced, productionCost: cost,
      /** Wer das Gerät wollte, aber keines mehr bekam. */
      missed: Math.max(0, ownUnits(demanded, model.id) - unitsSold),
    });
  }

  return {
    totalRevenue, totalProductCosts, totalUnitsSold, modelResults, salesByModelId, segmentUnits,
    relevantModels, newBrandAwareness, advertised, playerFirm, ownUnits, competitors, demandInput,
    expected, orders, capacity, creditTerms, production, firms, marketInput, market, storageCosts,
    productionCosts, bigOrder,
  };
}

export type Sales = ReturnType<typeof sellQuarter>;
