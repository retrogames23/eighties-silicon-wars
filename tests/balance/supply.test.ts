// Teilemarkt und Lieferverträge: dieselben Regeln für Spieler und Rivalen.

import { describe, it, expect } from "vitest";
import { GameMechanics, type Competitor } from "@/lib/game";
import { DIFFICULTY_PROFILES } from "@/lib/game/Difficulty";
import { forecastQuarter } from "@/lib/game/Forecast";
import { newCapacity } from "@/lib/game/Capacity";
import { planProduction, unitCostAt } from "@/lib/game/Production";
import {
  advanceContract, averageIndex, canSign, clampContract, CONTRACT_QUARTERS, contractAdvice, contractLimit, MIN_CONTRACT, offerIndex,
  partsAvailable, partsMarket, recommendContract, shortfallCost, SMALL_SERIES, type PartsMarket, type SupplyContract,
} from "@/lib/game/Supply";
import { newGame, playGame, SENSIBLE_BOTS } from "./bots";

type Any = any;
const LEVELS = ["easy", "normal", "hard"] as const;
const calm: PartsMarket = { index: 1, share: 1, warning: null };
const contract: SupplyContract = { units: 1000, index: 1.02, material: 200, quartersLeft: 4 };
const turn = (g: Any) => GameMechanics.processQuarterTurn(g) as Promise<Any>;
const next = (g: Any, r: Any) => ({ ...r.updatedGameState, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) });

/** Spielstand des Technikführers zu Beginn dieses Quartals, ohne Verträge. */
async function at(year: number, quarter: number, level: typeof LEVELS[number] = "normal"): Promise<Any> {
  let g = newGame(level, "teile");
  for (let t = 0; g.year !== year || g.quarter !== quarter; t++) { SENSIBLE_BOTS[2].play(g, t); delete g.supplyPlan; g = next(g, await turn(g)); }
  // Geld und Plätze im Überfluss: Hier geht es nur um die Teile.
  return { ...g, company: { ...g.company, cash: 1e9 }, capacity: newCapacity(1e6) };
}

describe("Teilemarkt", () => {
  it("schwankt um den Listenpreis, bei gleichem Spielstand immer gleich", () => {
    const quiet = { ...DIFFICULTY_PROFILES.normal, crisisCalendar: [] };
    const all: number[] = [];
    for (let seed = 0; seed < 40; seed++) for (let y = 1983; y <= 1992; y++) for (let q = 1; q <= 4; q++) {
      const m = partsMarket(quiet, y, q, `s${seed}`);
      expect(m).toEqual(partsMarket(quiet, y, q, `s${seed}`));
      expect(m).toMatchObject({ share: 1, warning: null });
      all.push(m.index);
    }
    expect(all.reduce((s, i) => s + i, 0) / all.length).toBeCloseTo(1, 1);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0.85);
    expect(Math.max(...all)).toBeLessThanOrEqual(1.15);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.1);
  });

  it("1988 werden Speicher auf jeder Stufe knapp und teuer — angekündigt ein Quartal vorher", () => {
    for (const level of LEVELS) {
      const [before, during] = [1, 2].map(q => partsMarket(DIFFICULTY_PROFILES[level], 1988, q, "s"));
      expect(before.warning).toBeGreaterThan(1.05);
      expect(before.share).toBe(1);
      expect(during.share).toBeLessThan(1);
      expect(during.warning).toBeNull();
      expect(contractAdvice(before)).toBe("shortage_ahead");
      // Der Festpreis liegt unter dem Tagespreis des Engpasses, aber über dem in ruhigen Zeiten.
      expect(offerIndex(before)).toBeLessThan(before.index * before.warning!);
      expect(offerIndex(before)).toBeGreaterThan(offerIndex({ ...before, warning: null }));
    }
  });
});

describe("Vertrag", () => {
  it("kostet in ruhigen Zeiten einen kleinen Aufschlag und lohnt sich bei günstigem Tagespreis", () => {
    expect(offerIndex(calm)).toBeGreaterThan(1);
    expect(contractAdvice(calm)).toBeNull();
    expect(contractAdvice({ ...calm, index: 0.9 })).toBe("cheap_parts");
  });

  it("läuft vier Quartale; erst im letzten lässt sich der nächste schließen", () => {
    let c = advanceContract(undefined, { units: 500, index: 1, material: 100 });
    for (let i = CONTRACT_QUARTERS; i > 1; i--) {
      expect(c!.quartersLeft).toBe(i);
      expect(canSign(c)).toBe(false);
      c = advanceContract(c, { units: 999, index: 2, material: 1 });
      expect(c!.units).toBe(500);
    }
    expect(canSign(c)).toBe(true);
    expect(advanceContract(c, null)).toBeUndefined();
  });

  it("empfiehlt eine sichere Menge, vor einem Engpass mehr, und nie mehr als erlaubt", () => {
    const history = [1000, 2000, 3000, 4000];
    expect(recommendContract(history, calm)).toBe(900);
    expect(recommendContract(history, { ...calm, warning: 1.3 })).toBe(1750);
    expect(recommendContract([], calm)).toBe(0);
    expect(contractLimit(history)).toBe(4000);
    expect(contractLimit([])).toBe(SMALL_SERIES);
    expect(clampContract(1e9, history)).toBe(4000);
    expect(clampContract(0, history)).toBe(MIN_CONTRACT);
  });

  it("im Engpass kommt die Vertragsmenge zur Zuteilung hinzu", () => {
    const tight = { ...calm, share: 0.7 }, history = [5000, 5000, 5000, 5000];
    expect(partsAvailable(undefined, calm, history)).toBe(Infinity);
    expect(partsAvailable(undefined, tight, history)).toBe(3500);
    expect(partsAvailable(contract, tight, history)).toBe(1000 + 2800);
    expect(partsAvailable(undefined, tight, [])).toBe(SMALL_SERIES);
  });

  it("rechnet zuerst die Vertragsteile, dann den Tagespreis, und die Hälfte für nicht gebrauchte", () => {
    expect(averageIndex(contract, 1.5, 800)).toBe(1.02);
    expect(averageIndex(contract, 1.5, 2000)).toBeCloseTo(1.26, 10);
    expect(averageIndex(undefined, 1.5, 2000)).toBe(1.5);
    expect(shortfallCost(contract, 1000)).toBe(0);
    expect(shortfallCost(contract, 600)).toBe(400 * 200 * 1.02 * 0.5);
  });

  it("die Produktion bleibt auch mit gemischten Teilepreisen im Budget", () => {
    const orders = [{ id: "a", wanted: 3000, material: 200 }, { id: "b", wanted: 1000, material: 400 }];
    for (const spot of [0.9, 1.4]) for (const budget of [0, 5000, 200_000, 500_000, 1_000_000, 1_300_000]) for (const lineUnits of [0, 2500]) {
      const p = planProduction(orders, budget, { units: 5000, lineUnits }, { units: 3500, indexAt: n => averageIndex(contract, spot, n) });
      const cost = orders.reduce((s, o) => s + p.units.get(o.id)! * unitCostAt(o.material * p.partsIndex, p.contractShare), 0);
      expect(cost).toBeLessThanOrEqual(budget + 0.01);
      if (p.limitedBy === "cash") expect(cost).toBeGreaterThan(budget - 1500);
    }
    expect(planProduction(orders, 1e9, { units: 5000, lineUnits: 0 }, { units: 3500, indexAt: () => 1 }).limitedBy).toBe("parts");
    expect(planProduction(orders, 1e9, { units: 3000, lineUnits: 0 }, { units: 3500, indexAt: () => 1 }).limitedBy).toBe("capacity");
  });
});

describe("In der echten Runde", () => {
  it("ein Vertrag gilt erst ab dem nächsten Quartal, zum Preis des Angebots", async () => {
    const g = await at(1986, 3);
    const f = (await forecastQuarter({ ...g, supplyPlan: 700 }))!;
    const without = await turn(g), signed = await turn({ ...g, supplyPlan: 700 });
    expect(signed.quarterResults.netCashFlow).toBe(without.quarterResults.netCashFlow);
    expect(f.supply.signed).toBe(700);
    expect(signed.updatedGameState.supply).toEqual({ units: 700, index: f.supply.offer, material: f.supply.material, quartersLeft: CONTRACT_QUARTERS });
    expect(signed.updatedGameState.supplyPlan).toBeUndefined();
    expect(without.updatedGameState.supply).toBeUndefined();
  });

  it("schützt im Engpass: mehr Geräte, billigere Teile", async () => {
    const g = await at(1988, 2);
    g.models = g.models.map((m: Any) => m.status === "released" ? { ...m, productionPlan: 20_000 } : m);
    const supply = { units: contractLimit(g.unitHistory), index: 1.05, material: 400, quartersLeft: 4 };
    const open = (await turn(g)).quarterResults, safe = (await turn({ ...g, supply })).quarterResults;
    expect(open.production.limitedBy).toBe("parts");
    expect(safe.capacity.used).toBeGreaterThan(open.capacity.used);
    expect(safe.supply.index).toBeLessThan(open.supply.index);
    expect(safe.modelResults[0].productionCost).toBeLessThan(open.modelResults[0].productionCost);
  });

  it("wer zu wenig baut, zahlt die Mindestmenge, und die Kasse geht auf", async () => {
    const g = await at(1986, 3);
    g.models = g.models.map((m: Any) => ({ ...m, productionPlan: 0 }));
    const q = (await turn({ ...g, supply: contract })).quarterResults;
    expect(q.expenses.partsShortfall).toBe(1000 * 200 * 1.02 * 0.5);
    const spent = Object.values(q.expenses as Record<string, number>).reduce((s, n) => s + n, 0);
    expect(Math.abs(q.netCashFlow - (q.totalRevenue + q.licenseIncome - spent))).toBeLessThanOrEqual(3);
  });

  it("die Prognose warnt vor dem Engpass genau ein Quartal vorher", async () => {
    const early = (await forecastQuarter(await at(1987, 4)))!, before = (await forecastQuarter(await at(1988, 1)))!;
    expect(early.supply.market.warning).toBeNull();
    expect(before.supply.market.warning).toBeGreaterThan(1.05);
    expect(before.supply.recommended).toBeGreaterThan(0);
  });

  it("Rivalen schließen Verträge nach denselben Regeln und nennen den Grund; auf Leicht nie", async () => {
    for (const level of ["normal", "easy"] as const) {
      const reasons = new Set<string>();
      let held = 0;
      await playGame({ name: "beobachter", play: (g: Any, t) => {
        for (const c of (g.competitors ?? []) as Competitor[]) {
          for (const m of c.moves ?? []) if (m.kind === "supply_deal") reasons.add(m.reason);
          if (c.supply) { held++; expect(c.supply.units).toBeLessThanOrEqual(1e5); expect(c.supply.units).toBeGreaterThanOrEqual(MIN_CONTRACT); }
        }
        SENSIBLE_BOTS[1].play(g, t);
      } }, level, "vertrag");
      if (level === "easy") expect(held).toBe(0);
      else {
        expect(held).toBeGreaterThan(10);
        expect(reasons.has("shortage_ahead")).toBe(true);
        expect([...reasons].every(r => r === "shortage_ahead" || r === "cheap_parts")).toBe(true);
      }
    }
  });
});
