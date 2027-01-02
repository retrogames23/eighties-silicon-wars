// Schritt 3: Kapazität und Teile fürs nächste Quartal, mit Empfehlungen.
import { EconomyModel } from "@/components/EconomyModel";
import { orderAhead, supplierOf } from "@/lib/game/BigOrders";
import * as CapacityRules from "@/lib/game/Capacity";
import { toMarketFirms } from "@/lib/game/CompetitorAI";
import * as Market from "@/lib/game/Market";
import { advanceDevelopment } from "@/lib/game/ModelDevelopment";
import * as Credit from "@/lib/game/OperatingCredit";
import * as Production from "@/lib/game/Production";
import * as Supply from "@/lib/game/Supply";
import { ModelStatusGuard } from "@/services/ModelStatusGuard";
import type { TurnState } from "./types";
import type { Setup } from "./prepare";
import type { Sales } from "./sell";

export function planNextQuarter(gameState: TurnState, setup: Setup, sales: Sales) {
  const { company } = gameState;
  const { diff, prevUnitHistory, effectiveBudget, modelsWithObsolescence, parts, bomMultiplier } = setup;
  const {
    relevantModels, advertised, playerFirm, ownUnits, demandInput, expected, orders, capacity,
    creditTerms, production, productionCosts,
  } = sales;

  // 5g. Kapazität: Was dieses Quartal kostet, und wie viele Plätze fürs nächste passen.
  //     Gerechnet mit dem Markt von heute, der Saison von morgen und Geräten, die dann fertig sind.
  const capacityCost = CapacityRules.capacityCosts(capacity, gameState.year);
  const creditUse = Credit.drawCredit(productionCosts, company.cash, creditTerms.rate);
  const nextAt = gameState.quarter === 4 ? { year: gameState.year + 1, quarter: 1 } : { year: gameState.year, quarter: gameState.quarter + 1 };
  const nextModels = ModelStatusGuard.getMarketRelevantModels(
    advanceDevelopment(modelsWithObsolescence, effectiveBudget.development, nextAt.year, nextAt.quarter));
  const nextUnits = Market.previewSales({
    ...nextAt, demand: demandInput.demand,
    firms: [playerFirm, ...toMarketFirms(advertised, diff, gameState.year, gameState.quarter)],
  }, Market.PLAYER_ID)(nextModels.map(m => ({ id: m.id, device: m })));
  // Erwartete Einnahmen mit mittlerem Zufall: Die Empfehlung verrät den echten nicht.
  const expectedRevenue = relevantModels.reduce((s, m) => s + m.price * Math.min(
    ownUnits(expected, m.id), Production.stockOf(m) + production.units.get(m.id)!), 0);
  // Ein Großauftrag fürs nächste Quartal braucht ebenfalls Plätze.
  const ahead = orderAhead(gameState.bigOrders), supplier = ahead && supplierOf(nextModels, ahead);
  const lineup = () => {
    const units = Object.values(nextUnits).reduce((s, n) => s + n, 0);
    return { units, material: nextModels.reduce((s, m) => s + nextUnits[m.id]
      * EconomyModel.calculateBOMCostsWithDecay(m, nextAt.year, nextAt.quarter, bomMultiplier), 0) / Math.max(1, units) };
  };
  const marketNext = lineup();
  if (supplier) nextUnits[supplier.id] += ahead.units;
  const { units: nextDemand, material: nextMaterial } = lineup();
  const recommendedBooking = CapacityRules.recommendBooking(capacity, nextDemand, CapacityRules.affordableUnits(
    company.cash + (gameState.operatingCredit ? creditTerms.limit : 0) + expectedRevenue, nextMaterial));
  const booking = gameState.capacityPlan === undefined ? recommendedBooking : CapacityRules.clampBooking(capacity, gameState.capacityPlan);
  const ordered = orders.reduce((s, o) => s + o.wanted, 0);
  const built = [...production.units.values()].reduce((s, n) => s + n, 0);
  const listMaterial = ordered > 0 ? orders.reduce((s, o) => s + o.wanted * o.material, 0) / ordered : 0;

  // 5h. Liefervertrag: Mindestabnahme abrechnen; ein neuer Vertrag beginnt nächstes Quartal.
  const shortfall = Supply.shortfallCost(gameState.supply, built);
  const supplyOffer = Supply.offerIndex(parts);
  const signed = gameState.supplyPlan !== undefined && listMaterial > 0 && Supply.canSign(gameState.supply)
    ? { units: Supply.clampContract(gameState.supplyPlan, prevUnitHistory), index: supplyOffer, material: Math.round(listMaterial) }
    : null;

  // Teile im nächsten Quartal: Ein Großauftrag kann auch an der Zuteilung scheitern.
  // Der Preis rechnet nur mit dem, was angekündigt ist.
  const contractNext = Supply.advanceContract(gameState.supply, signed);
  const available = Supply.partsAvailable(
    contractNext, Supply.partsMarket(diff, nextAt.year, nextAt.quarter, gameState.seedSalt),
    [...prevUnitHistory, sales.totalUnitsSold],
  );
  const partsNext = {
    available,
    costFactor: Supply.averageIndex(contractNext, Supply.expectedIndex(parts), Math.min(nextDemand, available)) * setup.megaFx.bomMultiplier,
  };

  return {
    marketNext, partsNext, capacityCost, creditUse, recommendedBooking, booking, ordered, built, listMaterial, shortfall,
    supplyOffer, signed,
  };
}

export type Plan = ReturnType<typeof planNextQuarter>;
