// Produktion und Lager: vorab bezahlen, begrenzt verkaufen, Reste tragen.

import { describe, it, expect } from "vitest";
import { GameMechanics } from "@/lib/game";
import { companyValue, playerValue } from "@/lib/game/CompanyValue";
import { forecastQuarter } from "@/lib/game/Forecast";
import { customerFlow, MARKET_SEGMENTS, PLAYER_ID, resolveMarket, withoutStockLimits, type MarketFirm, type MarketInput } from "@/lib/game/Market";
import {
  clearanceValue, clearStock, discontinue, parseQuantity, planProduction, recommendQuantity, settleStock, stockValue, withProduction,
} from "@/lib/game/Production";
import { newCapacity } from "@/lib/game/Capacity";
import { analyzeSales, explainSales } from "@/lib/game/SalesAnalysis";
import { newGame, SENSIBLE_BOTS } from "./bots";

const spec = (price: number) => ({ cpu: "MOS 6502", gpu: "MOS VIC", ram: "16KB RAM", sound: "PC Speaker", price, releaseYear: 1983, releaseQuarter: 1 });
const firm = (id: string, devices: [string, number, number?][]): MarketFirm => ({
  id, awareness: 0.6, reputation: { gamer: 50, business: 50, workstation: 50 },
  devices: devices.map(([d, price, stock]) => ({ id: d, device: spec(price), ...(stock !== undefined && { stock }) })),
});
const market = (firms: MarketFirm[]): MarketInput => ({ year: 1983, quarter: 2, firms, demand: { gamer: 1, business: 1, workstation: 1 }, seed: 1 });
const sold = (input: MarketInput, id: string, device?: string) => Object.entries(resolveMarket(input).units[id])
  .filter(([d]) => !device || d === device).reduce((s, [, u]) => s + u.gamer + u.business + u.workstation, 0);

/** Partie, in der das erste Gerät schon verkauft wird. */
async function selling() {
  let g = newGame("normal", "lager");
  for (let t = 0; t < 3; t++) {
    await SENSIBLE_BOTS[0].play(g, t);
    g = next(g, await GameMechanics.processQuarterTurn(g));
  }
  // Geld und Plätze im Überfluss: Hier geht es nur um Produktion und Lager.
  g.company = { ...g.company, cash: 5_000_000 };
  g.capacity = newCapacity(10_000);
  g.operatingCredit = false;
  return g;
}
const next = (g: any, r: any) =>
  ({ ...r.updatedGameState, competitors: r.updatedCompetitors, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) });
const order = (g: any, quantity: number) => ({ ...g, models: withProduction(g.models, g.models[0].id, quantity) });

describe("Markt mit begrenztem Vorrat", () => {
  it("verkauft höchstens den Vorrat und davon dann alles", () => {
    const wanted = sold(market([firm("ich", [["a", 400]]), firm("er", [["b", 400]])]), "ich");
    for (const stock of [0, 1, 7, 150, wanted - 1]) {
      expect(sold(market([firm("ich", [["a", 400, stock]]), firm("er", [["b", 400]])]), "ich")).toBe(stock);
    }
    expect(sold(market([firm("ich", [["a", 400, wanted + 5]]), firm("er", [["b", 400]])]), "ich")).toBe(wanted);
  });

  it("wer leer ausgeht, kauft teils bei der Konkurrenz, teils das andere eigene Gerät, teils gar nicht", () => {
    const full = market([firm("ich", [["a", 400], ["a2", 450]]), firm("er", [["b", 400]])]);
    const short = market([firm("ich", [["a", 400, 100], ["a2", 450]]), firm("er", [["b", 400]])]);
    const lost = sold(full, "ich", "a") - 100;
    expect(sold(short, "er")).toBeGreaterThan(sold(full, "er"));
    expect(sold(short, "ich", "a2")).toBeGreaterThan(sold(full, "ich", "a2"));
    expect(resolveMarket(short).undecided.gamer).toBeGreaterThan(resolveMarket(full).undecided.gamer);
    expect(sold(short, "er") - sold(full, "er") + sold(short, "ich", "a2") - sold(full, "ich", "a2")).toBeLessThan(lost);
  });

  it("gilt für jede Firma gleich, nicht nur für den Spieler", () => {
    const full = market([firm(PLAYER_ID, [["a", 400]]), firm("er", [["b", 400]])]);
    const short = market([firm(PLAYER_ID, [["a", 400]]), firm("er", [["b", 400, 50]])]);
    expect(sold(short, "er")).toBe(50);
    expect(sold(short, PLAYER_ID)).toBeGreaterThan(sold(full, PLAYER_ID));
  });

  it("jeder Käufer wird auch bei leeren Regalen genau einmal gezählt", () => {
    const s = market([firm(PLAYER_ID, [["a", 400, 300], ["a2", 500, 80]]), firm("er", [["b", 300, 2000]])]);
    for (const seg of MARKET_SEGMENTS) {
      const f = customerFlow(s, PLAYER_ID, seg);
      expect(f.own + f.unaware + f.nothing + f.others.er).toBe(f.buyers);
      const units = Object.values(resolveMarket(s).units[PLAYER_ID]).reduce((n, u) => n + u[seg], 0);
      expect(Math.abs(f.own - units)).toBeLessThanOrEqual(2);
    }
  });
});

describe("Lager und Geld", () => {
  it("kürzt alle Bestellungen gleich, wenn das Geld nicht reicht, und verträgt Schulden", () => {
    // Ohne eigene Linien kostet jedes Gerät den Aufschlag des Fertigers.
    const plan = (budget: number, orders = [{ id: "a", wanted: 100, material: 100 }, { id: "b", wanted: 50, material: 200 }]) =>
      [...planProduction(orders, budget, { units: 1e9, lineUnits: 0 }).units.values()];
    expect(plan(21_600)).toEqual([100, 50]);
    expect(plan(10_800)).toEqual([50, 25]);
    expect(plan(-5)).toEqual([0, 0]);
    expect(plan(-5, [{ id: "a", wanted: 0, material: 100 }])).toEqual([0]);
  });

  it("rechnet mit Durchschnittskosten und schreibt ab, wenn Bauteile billiger werden", () => {
    const s = settleStock({ stock: 100, stockCost: 300, produced: 100, cost: 200, sold: 150 });
    expect(s).toEqual({ averageCost: 250, left: 50, stockCost: 200, writeDown: 2500, storage: 1000 });
    expect(settleStock({ stock: 0, stockCost: 0, produced: 0, cost: 200, sold: 0 }).left).toBe(0);
  });

  it("Empfehlung und Eingabe", () => {
    expect(recommendQuantity(120, 50)).toBe(70);
    expect(recommendQuantity(20, 50)).toBe(0);
    expect(parseQuantity("0")).toBe(0);
    for (const bad of ["", " ", "-1", "2.5", "viele"]) expect(parseQuantity(bad)).toBeNull();
  });

  it("Lager zählt im Firmenwert nur zum Restpostenpreis, Verramschen ändert den Wert deshalb nicht", () => {
    const g: any = { company: { name: "x", cash: 1000 }, models: [{ id: "a", stock: 10, stockCost: 200, status: "released" }] };
    expect(playerValue(g).total).toBe(2000);
    const cleared = clearStock(g, "a");
    expect(cleared.company.cash).toBe(2000);
    expect(playerValue(cleared).total).toBe(2000);
    expect(clearStock(cleared, "a").company.cash).toBe(2000);
    const gone = discontinue(g, "a");
    expect([gone.models[0].status, gone.company.cash, gone.models[0].stock]).toEqual(["discontinued", 2000, 0]);
    expect(companyValue({ cash: 5 }).stock).toBe(0);
  });
});

describe("In der echten Runde", () => {
  it("wird die ganze Produktion bezahlt, der Rest bleibt im Lager und wird später verkauft", async () => {
    const g = await selling();
    const plan = (await GameMechanics.processQuarterTurn(g)).quarterResults;
    const r = await GameMechanics.processQuarterTurn(order(g, 5000));
    const m = r.quarterResults.modelResults[0];
    expect(m.stock).toBe(m.stockBefore + 5000 - m.unitsSold);
    expect(r.quarterResults.expenses.productCosts - plan.expenses.productCosts).toBeGreaterThan(m.productionCost * (5000 - plan.modelResults[0].produced) * 0.99);
    expect(r.quarterResults.expenses.storage).toBeGreaterThan(0);

    // Voriges Lager deckt die Nachfrage: Es muss nichts gebaut werden, und die eigene Menge gilt nicht weiter.
    const after = next(g, r);
    expect(after.models[0].productionPlan).toBeUndefined();
    const later = (await GameMechanics.processQuarterTurn(after)).quarterResults;
    expect(later.modelResults[0].produced).toBe(0);
    expect(later.totalUnitsSold).toBeGreaterThan(0);
  });

  it("zu wenig gebaut heißt weniger verkauft, und die Rivalen verkaufen mehr", async () => {
    const g = await selling();
    const rivals = (r: any) => Object.values(r.updatedGameState.rivalUnitHistory as Record<string, number[]>).reduce((s, u) => s + u.at(-1)!, 0);
    const plan = await GameMechanics.processQuarterTurn(g), short = await GameMechanics.processQuarterTurn(order(g, 10));
    const m = short.quarterResults.modelResults[0];
    expect(m.unitsSold).toBe(10 + m.stockBefore);
    expect(m.missed).toBeGreaterThan(100);
    expect(rivals(short)).toBeGreaterThan(rivals(plan));
  });

  it("ohne Geld wird nicht gebaut", async () => {
    const g = await selling();
    const q = (await GameMechanics.processQuarterTurn({ ...g, company: { ...g.company, cash: -1 } })).quarterResults;
    expect(q.modelResults[0].produced).toBe(0);
    expect(q.production.limitedBy).toBe("cash");
    expect(Number.isFinite(q.netCashFlow)).toBe(true);
  });

  it("ein volles Lager ist kein Verlust in voller Höhe, der Abverkauf kein geschenkter Gewinn", async () => {
    const g = await selling();
    const history = (r: any) => r.updatedGameState.profitHistory.at(-1);
    const plan = await GameMechanics.processQuarterTurn(g), full = await GameMechanics.processQuarterTurn(order(g, 5000));
    const extra = full.quarterResults.expenses.productCosts - plan.quarterResults.expenses.productCosts;
    expect(history(plan) - history(full)).toBeLessThan(extra * 0.2);
    // Verramschen verliert den halben Lagerwert — auch im Gewinn.
    const after = next(g, full);
    const cleared = clearStock(after, after.models[0].id);
    const a = await GameMechanics.processQuarterTurn(cleared);
    expect(a.updatedGameState.clearanceIncome).toBe(0);
    const spent = a.quarterResults.netCashFlow + a.quarterResults.stock.value;
    expect(history(a)).toBeCloseTo(spent - stockValue(after.models) + clearanceValue(after.models), -2);
  });

  it("die Empfehlung ist die Voreinstellung, verrät den Zufall nicht und steht in der Prognose", async () => {
    const g = await selling();
    const f = (await forecastQuarter(g))!;
    const q = (await GameMechanics.processQuarterTurn(g)).quarterResults;
    expect(f.models[0].recommended).toBe(q.modelResults[0].recommended);
    expect(f.models[0].produced).toBe(q.modelResults[0].produced);
    expect(f.models[0].left.high).toBeGreaterThan(0);
    expect(f.models[0].missed.high).toBeGreaterThan(0);
    const other = (await GameMechanics.processQuarterTurn(g, undefined, { luck: () => 0.6 })).quarterResults;
    expect(other.totalUnitsSold).not.toBe(q.totalUnitsSold);
    expect(other.modelResults[0].recommended).toBe(q.modelResults[0].recommended);
  });

  it("entgangene Verkäufe sind eine eigene Ursache, und alle Ursachen gehen weiter auf", async () => {
    const g = await selling();
    const r = await GameMechanics.processQuarterTurn(order(g, 10));
    const a = analyzeSales(g, r);
    const cause = a.changes!.find(c => c.cause === "soldOut")!;
    expect(cause.units).toBeLessThan(-100);
    expect(a.changes!.reduce((s, c) => s + c.units, 0)).toBe(a.after - a.before);
    const s = r.updatedGameState.marketSnapshot;
    expect(explainSales(withoutStockLimits(s, PLAYER_ID), s)).toEqual([{ cause: "soldOut", units: a.after - r.quarterResults.modelResults[0].missed - a.after }]);
    expect(Object.values(a.segments).reduce((n, x) => n + x.missed, 0)).toBe(r.quarterResults.modelResults[0].missed);
  });
});
