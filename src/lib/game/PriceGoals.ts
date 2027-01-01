// ============================================================================
// PriceGoals — der Spieler wählt je Gerät ein Ziel, der Preis folgt ihm jedes Quartal.
//
//   Marktanteil  so günstig wie möglich: mehr Kunden, die später wiederkommen
//   Gewinn       der höchste Gewinn in diesem Quartal
//   Premium      so teuer wie möglich: wenige Käufer, aber ein edles Markenbild (nextImage in Market.ts)
//
// Marktanteil und Premium verzichten dafür auf höchstens GIVE_UP des möglichen Gewinns
// aus dem Verkauf. Das ist bewusst wenig: Gehälter und Werbung sind davon noch zu bezahlen.
// Gerechnet wird mit dem heutigen Markt und allen Rivalen. Ein von Hand gesetzter
// Preis hat kein Ziel und bleibt, wie er ist. Reine Funktionen ohne Zufall.
// ============================================================================

import { EconomyModel } from "@/components/EconomyModel";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { PRICE_HIKE_TOLERANCE, type MarketDevice } from "@/lib/game/Market";
import { marketView, type MarketView } from "@/lib/game/MarketView";
import type { GameState } from "@/lib/game/NewGame";
import { activeWorldEvents } from "@/lib/game/Playthrough";
import { projectBonus } from "@/lib/game/Projects";
import { investorHelp } from "@/lib/game/Shareholders";
import { averageIndex, partsMarket } from "@/lib/game/Supply";
import { worldEventsToSimEffects } from "@/lib/game/WorldDirector";
import type { ComputerModel } from "@/types/ComputerModel";

export const PRICE_GOALS = ["share", "profit", "premium"] as const;
export type PriceGoal = typeof PRICE_GOALS[number];

/** Anteil des möglichen Gewinns, auf den Marktanteil und Premium verzichten. */
const GIVE_UP = { share: 0.04, premium: 0.15 };
/** Kein Zielpreis liegt näher an den Selbstkosten. */
const LEAST_MARGIN = 1.03;
/** Geprüfte Preise: vom Selbstkostenpreis bis zum Fünffachen. */
const STEP = 1.03, STEPS = 54;

export interface GoalPrice {
  price: number;
  /** Erwarteter Absatz im Quartal und Gewinn daraus, bei normaler Konjunktur. */
  units: number;
  profit: number;
}

/** Absatz und Gewinn zu einem Preis. */
type Quote = (price: number) => GoalPrice;

/** Der beste Preis je Ziel. `breakEven`: kostendeckender Preis heute. */
export function goalPrices(breakEven: number, quote: Quote): Record<PriceGoal, GoalPrice> {
  const options = Array.from({ length: STEPS }, (_, i) => Math.ceil(breakEven * LEAST_MARGIN * STEP ** i))
    // Runde Preise, aber nie unter den Kosten.
    .map(exact => quote(exact < 100 ? exact : Math.ceil(exact / 10) * 10));
  const best = options.reduce((a, b) => b.profit > a.profit ? b : a);
  const enough = (giveUp: number) => options.filter(o => o.profit >= best.profit * (1 - giveUp));
  return { share: enough(GIVE_UP.share)[0], profit: best, premium: enough(GIVE_UP.premium).at(-1)! };
}

/** Teilepreis dieses Quartals gegenüber der Liste, bei einer Produktion wie zuletzt. */
function partsFactor(g: GameState): number {
  const world = worldEventsToSimEffects(activeWorldEvents(g.worldEvents)).bomMultiplier;
  const spot = partsMarket(getDifficultyFromGameState(g), g.year, g.quarter, g.seedSalt, world).index;
  return averageIndex(g.supply, spot, g.unitHistory?.at(-1) ?? 0) * projectBonus(g.megaProjects).parts * investorHelp(g.vcRounds).parts * (1 - (g.pacts?.supplier?.discount ?? 0));
}

/** Zielpreise eines Geräts auf dem heutigen Markt. Nie teurer, als es die Kunden hinnehmen (PRICE_HIKE_TOLERANCE). */
export function goalOffers(g: GameState, device: MarketDevice & { id: string; lastQuarterPrice?: number }, market: MarketView = marketView(g)): Record<PriceGoal, GoalPrice> {
  const cost = EconomyModel.calculateBOMCostsWithDecay(device, g.year, g.quarter) * partsFactor(g);
  const breakEven = EconomyModel.breakEvenPrice(cost, g.year);
  const quote: Quote = price => {
    const units = market.expectedUnits({ ...device, price }, device.id);
    return { price, units, profit: Math.round((price - breakEven) * (1 - EconomyModel.ADMIN_SHARE) * units) };
  };
  const highest = device.lastQuarterPrice ? Math.floor(device.lastQuarterPrice * (1 + PRICE_HIKE_TOLERANCE)) : Infinity;
  const goals = goalPrices(breakEven, quote);
  return Object.fromEntries(PRICE_GOALS.map(goal => [goal, goals[goal].price > highest ? quote(highest) : goals[goal]])) as Record<PriceGoal, GoalPrice>;
}

/** Was alle Geräte im Handel heute zusammen je Quartal einbringen. */
export function lineupProfit(g: GameState, market: MarketView): number {
  return g.models.filter(m => m.status === "released").reduce((sum, m) => {
    const cost = EconomyModel.calculateBOMCostsWithDecay(m, g.year, g.quarter) * partsFactor(g);
    return sum + market.expectedUnits(m as ComputerModel & MarketDevice, m.id) * (m.price - EconomyModel.breakEvenPrice(cost, g.year)) * (1 - EconomyModel.ADMIN_SHARE);
  }, 0);
}

/** Zielpreise eines eigenen Geräts. Was noch in Entwicklung ist, gilt als heute erschienen. */
export const offersFor = (g: GameState, m: ComputerModel, market?: MarketView): Record<PriceGoal, GoalPrice> =>
  goalOffers(g, (m.status === "development" ? { ...m, releaseYear: g.year, releaseQuarter: g.quarter } : m) as ComputerModel & MarketDevice, market);

/** Ziel wählen; der Preis gilt ab dem laufenden Quartal. */
export const withGoal = (g: GameState, id: string, goal: PriceGoal): GameState =>
  ({ ...g, models: g.models.map(m => m.id === id && m.status !== "discontinued" ? { ...m, priceGoal: goal, price: offersFor(g, m)[goal].price } : m) });

/** Zu Beginn eines Quartals: Jedes Gerät mit Ziel bekommt seinen neuen Preis. */
export function followGoals(g: GameState): GameState {
  const follows = (m: ComputerModel) => m.priceGoal !== undefined && m.status !== "discontinued";
  if (!g.models.some(follows)) return g;
  const market = marketView(g);
  return { ...g, models: g.models.map(m => follows(m) ? { ...m, price: offersFor(g, m, market)[m.priceGoal!].price } : m) };
}
