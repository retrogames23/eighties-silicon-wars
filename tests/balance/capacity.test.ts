// Kapazität, eigene Montage und Betriebskredit: dieselben Regeln für Spieler und Rivalen.

import { describe, it, expect } from "vitest";
import { GameMechanics, type Competitor } from "@/lib/game";
import {
  advanceCapacity, BOOKING_GROWTH, bookingLimit, cancelLine, capacityCosts, capacityOf, capacityUnits, clampBooking, closeLine,
  FREE_SLOTS, LINE, lineCost, linePayback, newCapacity, orderLine, recommendBooking, withBooking,
} from "@/lib/game/Capacity";
import { forecastQuarter } from "@/lib/game/Forecast";
import { creditLimit, drawCredit } from "@/lib/game/OperatingCredit";
import { planProduction, unitCostAt } from "@/lib/game/Production";
import { newGame, playGame, SENSIBLE_BOTS, type Bot } from "./bots";

type Any = any;
const turn = (g: Any) => GameMechanics.processQuarterTurn(g) as Promise<Any>;
const next = (g: Any, r: Any) => ({
  ...r.updatedGameState, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0),
});

/** Spielstand der Mittelklasse nach so vielen Quartalen. */
async function after(quarters: number, seed = "kapazität"): Promise<Any> {
  let g = newGame("normal", seed);
  for (let t = 0; t < quarters; t++) { SENSIBLE_BOTS[1].play(g, t); g = next(g, await turn(g)); }
  return g;
}

describe("Regeln der Kapazität", () => {
  it("Plätze gelten ab dem nächsten Quartal und wachsen höchstens auf das Doppelte", () => {
    const c = newCapacity();
    expect(capacityUnits(c)).toBe(FREE_SLOTS);
    expect(clampBooking(c, 1e6)).toBe(FREE_SLOTS * BOOKING_GROWTH);
    expect(clampBooking(c, 0)).toBe(FREE_SLOTS);
    const grown = advanceCapacity(advanceCapacity(c, 2000), 4000);
    expect(grown.contract).toBe(4000);
    // Nach einem ruhigen Quartal zählt noch die größte Reservierung des Jahres, danach nicht mehr.
    let quiet = advanceCapacity(grown, FREE_SLOTS);
    expect(bookingLimit(quiet)).toBe(8000);
    for (let i = 0; i < 3; i++) quiet = advanceCapacity(quiet, FREE_SLOTS);
    expect(bookingLimit(quiet)).toBe(FREE_SLOTS * BOOKING_GROWTH);
  });

  it("die Kleinserie ist gebührenfrei, leere Plätze darüber kosten trotzdem", () => {
    expect(capacityCosts(newCapacity(), 1983).total).toBe(0);
    expect(capacityCosts(newCapacity(5000), 1983).reservation).toBe(4000 * 15);
  });

  it("eine Linie wird über zwei Quartale bezahlt und baut danach mit", () => {
    let c = orderLine({ year: 1983, company: { cash: 1e8 } } as Any).capacity!;
    let paid = 0;
    for (let i = 0; i < LINE.buildQuarters; i++) { expect(c.lines).toBe(0); paid += capacityCosts(c, 1983).construction; c = advanceCapacity(c, 0); }
    expect(paid).toBe(lineCost(1983));
    expect([c.lines, c.building.length, capacityUnits(c)]).toEqual([1, 0, FREE_SLOTS + LINE.units]);
    expect(capacityCosts(c, 1983).upkeep).toBe(LINE.upkeep);
  });

  it("bestellen, zurücknehmen, schließen", () => {
    const g: Any = { year: 1983, company: { cash: 1e8 } };
    expect(orderLine({ ...g, company: { cash: 1000 } }).capacity).toBeUndefined();
    expect(cancelLine(orderLine(g)).capacity!.building).toEqual([]);
    // Ein angefangener Bau lässt sich nicht mehr zurücknehmen.
    const started = { ...g, capacity: { ...newCapacity(), building: [1] } };
    expect(cancelLine(started)).toBe(started);
    expect(closeLine({ ...g, capacity: { ...newCapacity(), lines: 2 } }).capacity!.lines).toBe(1);
    expect(closeLine(g)).toBe(g);
  });

  it("empfiehlt nie mehr Plätze, als die Firma Geräte bezahlen könnte, und zieht eigene Linien ab", () => {
    const c = newCapacity(10_000);
    expect(recommendBooking(c, 5000, Infinity)).toBe(6000);
    expect(recommendBooking(c, 5000, 3000)).toBe(3000);
    expect(recommendBooking({ ...c, lines: 1 }, 5000, Infinity)).toBe(3500);
  });

  it("eine Linie lohnt sich nur bei genug Stückzahl", () => {
    const c = newCapacity();
    expect(linePayback(c, [], 500, 1986)).toBeNull();
    expect(linePayback(c, [300, 300, 300, 300], 500, 1986)).toBeNull();
    const busy = linePayback(c, [8000, 8000, 8000, 8000], 800, 1986)!;
    expect(busy).toBeGreaterThan(4);
    expect(linePayback({ ...c, lines: 3 }, [8000, 8000, 8000, 8000], 800, 1986) ?? Infinity).toBeGreaterThan(busy);
  });

  it("baut zuerst auf eigenen Linien und bleibt immer im Budget", () => {
    const orders = [{ id: "a", wanted: 3000, material: 200 }, { id: "b", wanted: 1000, material: 400 }];
    const full = planProduction(orders, 1e9, { units: 10_000, lineUnits: 2500 });
    expect(full).toMatchObject({ limitedBy: null, contractShare: 1500 / 4000 });
    expect(planProduction(orders, 1e9, { units: 2000, lineUnits: 0 }).limitedBy).toBe("capacity");
    for (const budget of [0, 1000, 300_000, 600_000, 625_000, 700_000, 900_000, 1_024_000, 2_000_000]) for (const lineUnits of [0, 2500, 5000]) {
      const p = planProduction(orders, budget, { units: 5000, lineUnits });
      const cost = orders.reduce((s, o) => s + p.units.get(o.id)! * unitCostAt(o.material, p.contractShare), 0);
      expect(cost).toBeLessThanOrEqual(budget + 0.01);
      // Das Geld wird auch ausgeschöpft: Es fehlt höchstens je ein Gerät.
      if (p.limitedBy === "cash") expect(cost).toBeGreaterThan(budget - 1300);
    }
  });
});

describe("Kapazität in der echten Runde", () => {
  it("zu wenig Plätze begrenzen die Produktion; mehr Reservierung hilft erst im nächsten Quartal", async () => {
    const g = await after(7);
    const tight = { ...g, capacity: newCapacity(), capacityPlan: undefined };
    const a = await turn(tight), b = await turn(withBooking(tight, 2000));
    expect(a.quarterResults.production.limitedBy).toBe("capacity");
    expect(a.quarterResults.totalUnitsSold).toBe(b.quarterResults.totalUnitsSold);
    expect(a.quarterResults.capacity.used).toBeLessThanOrEqual(FREE_SLOTS);
    expect(b.updatedGameState.capacity.contract).toBe(2000);
    expect(b.updatedGameState.capacityPlan).toBeUndefined();
  });

  it("eigene Linien machen jedes Gerät billiger, kosten aber jedes Quartal", async () => {
    const g = await after(9);
    const contract = (await turn({ ...g, capacity: newCapacity(20_000) })).quarterResults;
    const own = (await turn({ ...g, capacity: { ...newCapacity(20_000), lines: 4 } })).quarterResults;
    expect(contract.modelResults[0].productionCost / own.modelResults[0].productionCost).toBeCloseTo(1.08, 5);
    expect(own.expenses.capacity).toBeGreaterThan(contract.expenses.capacity);
  });

  it("die Empfehlung verrät den Zufall nicht, steht in der Prognose und gilt ohne eigene Angabe", async () => {
    const g = await after(8);
    const f = (await forecastQuarter(g))!;
    const r = await turn({ ...g, capacityPlan: undefined });
    const other = await GameMechanics.processQuarterTurn({ ...g, capacityPlan: undefined }, undefined, { luck: () => 0.9 }) as Any;
    expect(other.quarterResults.capacity.recommended).toBe(r.quarterResults.capacity.recommended);
    expect(f.capacity.recommended).toBe(r.quarterResults.capacity.recommended);
    expect(r.updatedGameState.capacity.contract).toBe(f.capacity.recommended);
  });

  it("ältere Spielstände steigen mit genug Plätzen ein", async () => {
    const { capacity: _, ...old } = await after(12);
    expect(capacityUnits(capacityOf(old))).toBeGreaterThanOrEqual(2 * Math.max(...old.unitHistory));
    old.competitors = old.competitors.map(({ capacity: _c, capacityPlan: _p, revenueHistory: _r, ...c }: Any) => c);
    const r = await turn(old);
    expect(r.quarterResults.production.limitedBy).not.toBe("capacity");
    expect(r.updatedCompetitors.every((c: Competitor) => c.status === "bankrupt" || (c.capacity!.contract >= FREE_SLOTS && Number.isFinite(c.cash)))).toBe(true);
  });

  it("Rivalen bauen nie mehr, als sie Plätze haben, und errichten eigene Linien mit Grund", async () => {
    const lines: Any[] = [];
    let checked = 0;
    await playGame({ name: "beobachter", play: async (g: Any, t: Any) => {
      for (const c of (g.competitors ?? []) as Competitor[]) {
        lines.push(...(c.moves ?? []).filter(m => m.kind === "new_line"));
        if (c.status !== "bankrupt" && c.capacity) { checked++; expect(c.capacity.contract).toBeGreaterThanOrEqual(FREE_SLOTS); }
      }
      await SENSIBLE_BOTS[1].play(g, t);
    } }, "normal", "linien");
    expect(checked).toBeGreaterThan(200);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.every(m => m.reason === "cheaper_units")).toBe(true);
    // Ohne Plätze keine Geräte: Alle Rivalen auf Kleinserie begrenzt.
    const g = await after(6);
    g.competitors = g.competitors.map((c: Competitor) => ({ ...c, cash: 1e9, capacity: newCapacity(), models: c.models.map(m => ({ ...m, stock: 0, stockCost: 0 })) }));
    const r = await turn(g);
    for (const c of r.updatedCompetitors as Competitor[]) if (c.status !== "bankrupt") expect(c.books!.units).toBeLessThanOrEqual(FREE_SLOTS);
  });
});

describe("Betriebskredit", () => {
  it("richtet sich nach Umsatz und Lager, offene Kredite verkleinern ihn", () => {
    expect(creditLimit({ revenues: [100, 300], stock: 50 })).toBe(125);
    expect(creditLimit({ revenues: [100, 300], stock: 50, debt: 100 })).toBe(25);
    expect(creditLimit({ revenues: [], stock: 0, debt: 100 })).toBe(0);
    expect(drawCredit(1000, 400, 0.16)).toEqual({ drawn: 600, interest: 24 });
    expect(drawCredit(1000, -400, 0.16).drawn).toBe(1000);
    expect(drawCredit(300, 400, 0.16)).toEqual({ drawn: 0, interest: 0 });
  });

  it("streckt nur die Produktion vor, kostet Zinsen und hinterlässt keine Schuld", async () => {
    const g = await after(8);
    const poor = { ...g, loans: [], company: { ...g.company, cash: 50_000 } };
    const without = await turn({ ...poor, operatingCredit: false }), withCredit = await turn({ ...poor, operatingCredit: true });
    const { credit } = withCredit.quarterResults.production;
    expect(without.quarterResults.production.limitedBy).toBe("cash");
    expect(without.quarterResults.expenses.creditInterest).toBe(0);
    expect(credit.drawn).toBeGreaterThan(0);
    expect(credit.drawn).toBeLessThanOrEqual(credit.limit);
    expect(withCredit.quarterResults.expenses.creditInterest).toBe(credit.interest);
    expect(withCredit.quarterResults.totalUnitsSold).toBeGreaterThan(without.quarterResults.totalUnitsSold);
    expect(withCredit.updatedGameState.loans).toEqual([]);
    const q = withCredit.quarterResults;
    const spent = Object.values(q.expenses as Record<string, number>).reduce((s, n) => s + n, 0);
    expect(Math.abs(q.netCashFlow - (q.totalRevenue + q.licenseIncome - spent))).toBeLessThanOrEqual(3);
  });
});

describe("Planung zahlt sich aus", () => {
  const bot = SENSIBLE_BOTS[2];
  const variant = (change: (g: Any) => void): Bot => ({ name: "Variante", play: async (g, t) => { await bot.play(g, t); change(g); } });
  for (const [name, change] of [
    ["nie zusätzliche Plätze", (g: Any) => { g.capacityPlan = FREE_SLOTS; g.capacity = { ...capacityOf(g), building: [] }; }],
    ["immer so viele Plätze wie möglich", (g: Any) => { Object.assign(g, withBooking(g, 1e9)); }],
  ] as [string, (g: Any) => void][]) it(`schlechter als mit Plan: ${name}`, async () => {
    const value = async (b: Bot) => (await playGame(b, "normal", "s1")).end.finalResults?.ranking?.find((r: Any) => r.id === "player")?.value ?? 0;
    expect(await value(variant(change))).toBeLessThan(await value(bot));
  });
});
