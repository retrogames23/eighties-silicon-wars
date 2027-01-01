// Nachvollziehbarkeit: Prognose, Ursachen und Marktbericht stimmen mit der echten Runde überein.

import { describe, it, expect } from "vitest";
import { GameMechanics } from "@/lib/game";
import { forecastQuarter, type Range } from "@/lib/game/Forecast";
import { customerFlow, MARKET_SEGMENTS, PLAYER_ID, resolveMarket, type MarketFirm } from "@/lib/game/Market";
import { analyzeSales, explainSales, type MarketSnapshot } from "@/lib/game/SalesAnalysis";
import { withPrice } from "@/lib/game/ModelFactory";
import { newGame, SENSIBLE_BOTS } from "./bots";
import type { DifficultyId } from "@/lib/game/Difficulty";

const inside = (r: Range, n: number) => n >= r.low - 1e-6 && n <= r.high + 1e-6;

/** Spielt eine Partie und ruft `check` für jede Runde mit Stand davor, Prognose und Ergebnis auf. */
async function watch(bot: number, level: DifficultyId, turns: number, check: (g: any, r: any, f: any) => void) {
  let g = newGame(level, `einsicht-${bot}`);
  for (let t = 0; t < turns; t++) {
    await SENSIBLE_BOTS[bot].play(g, t);
    const before = JSON.stringify(g);
    const f = await forecastQuarter(g);
    expect(JSON.stringify(g)).toBe(before);
    const r = await GameMechanics.processQuarterTurn(g);
    check(g, r, f);
    if (r.gameEndCondition?.isGameEnded) return;
    g = { ...r.updatedGameState, competitors: r.updatedCompetitors, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) };
  }
}

const device = (price: number) => ({
  id: "d", device: { cpu: "MOS 6502", gpu: "MOS VIC", ram: "16KB RAM", sound: "PC Speaker", price, releaseYear: 1983, releaseQuarter: 1 },
});
const firm = (id: string, price: number, extra: Partial<MarketFirm> = {}): MarketFirm =>
  ({ id, awareness: 0.6, reputation: { gamer: 50, business: 50, workstation: 50 }, devices: [device(price)], ...extra });
const snapshot = (firms: MarketFirm[], extra: Partial<MarketSnapshot> = {}): MarketSnapshot =>
  ({ year: 1983, quarter: 2, firms, demand: { gamer: 1, business: 1, workstation: 1 }, seed: 1, ...extra });
const units = (s: MarketSnapshot) =>
  Object.values(resolveMarket(s).units[PLAYER_ID]).reduce((n, d) => n + d.gamer + d.business + d.workstation, 0);

describe("Prognose", () => {
  for (const [bot, level] of [[0, "normal"], [1, "easy"], [2, "hard"], [3, "normal"]] as const) {
    it(`das Ergebnis liegt in jeder Runde in der Spanne (${SENSIBLE_BOTS[bot].name.split(":")[0]}, ${level})`, async () => {
      const outside: string[] = [];
      await watch(bot, level, 40, (g, r, f) => {
        const q = r.quarterResults;
        if (!inside(f.units, q.totalUnitsSold)) outside.push(`${g.year}/${g.quarter} Verkäufe`);
        if (!inside(f.revenue, q.totalRevenue)) outside.push(`${g.year}/${g.quarter} Umsatz`);
        if (!inside(f.cashFlow, q.netCashFlow)) outside.push(`${g.year}/${g.quarter} Kasse ${q.netCashFlow} ${JSON.stringify(f.cashFlow)}`);
        f.models.forEach((m: any, i: number) => {
          if (!inside(m.units, q.modelResults[i].unitsSold)) outside.push(`${g.year}/${g.quarter} ${m.name}`);
        });
        if ((q.bankruptcy || q.emergencyLoanGranted) && f.failure === "none") outside.push(`${g.year}/${g.quarter} Pleite ohne Warnung`);
      });
      expect(outside).toEqual([]);
    }, 20_000);
  }

  it("reagiert auf eine Preisänderung", async () => {
    let state: any;
    await watch(1, "normal", 6, g => { if (g.models.some((m: any) => m.status === "released")) state = g; });
    const id = state.models.find((m: any) => m.status === "released").id;
    const price = state.models.find((m: any) => m.id === id).price;
    const dear = await forecastQuarter({ ...state, models: withPrice(state.models, id, price * 2) });
    // Was die Käufer wollen: Bei ausverkauften Geräten fehlen am Ende nur weniger.
    const wanted = (f: typeof dear) => f!.models.reduce((s, m) => s + m.units.expected + m.missed.expected, 0);
    expect(wanted(dear)).toBeLessThan(wanted(await forecastQuarter(state)));
  });

  it("nach dem Spielende gibt es keine", async () => {
    expect(await forecastQuarter({ ...newGame("normal"), year: 1993 })).toBeNull();
  });
});

describe("Ursachen", () => {
  it("ergeben in jeder Runde genau die Veränderung der Verkäufe", async () => {
    let compared = 0;
    await watch(2, "normal", 40, (g, r) => {
      const a = analyzeSales(g, r);
      expect(a.after).toBe(r.quarterResults.totalUnitsSold);
      if (!a.changes) return;
      expect(a.before).toBe(g.unitHistory.at(-1));
      expect(a.changes.reduce((s: number, c: any) => s + c.units, 0)).toBe(a.after - a.before);
      compared++;
    });
    expect(compared).toBe(39);
  }, 20_000);

  it("eine einzelne Änderung wird allein ihrer Ursache zugeschrieben", () => {
    const base = snapshot([firm(PLAYER_ID, 400), firm("ibm", 500), firm("atari", 450)]);
    const [me, ibm, atari] = base.firms;
    const cases: [string, MarketSnapshot][] = [
      ["price", snapshot([firm(PLAYER_ID, 300), ibm, atari])],
      ["awareness", snapshot([{ ...me, awareness: 0.8 }, ibm, atari])],
      ["reputation", snapshot([{ ...me, reputation: { gamer: 90, business: 50, workstation: 50 } }, ibm, atari])],
      ["projects", snapshot([{ ...me, pull: 1.3 }, ibm, atari])],
      ["lineup", snapshot([{ ...me, devices: [...me.devices, { ...device(250), id: "neu" }] }, ibm, atari])],
      ["atari", snapshot([me, ibm, firm("atari", 250)])],
      ["ibm", snapshot([me, atari])],
      ["economy", snapshot([me, ibm, atari], { demand: { gamer: 0.8, business: 1, workstation: 1 } })],
      ["luck", snapshot([me, ibm, atari], { seed: 2 })],
    ];
    for (const [cause, after] of cases) {
      expect(explainSales(base, after)).toEqual([
        cause === "atari" || cause === "ibm" ? { cause: "rival", rival: cause, units: units(after) - units(base) }
          : { cause, rival: undefined, units: units(after) - units(base) },
      ]);
    }
  });

  it("der erste Verkaufsstart gehört ganz dem neuen Gerät", () => {
    const before = snapshot([{ ...firm(PLAYER_ID, 400), devices: [] }, firm("ibm", 500)]);
    const after = snapshot([firm(PLAYER_ID, 400), firm("ibm", 300)], { quarter: 4 });
    expect(explainSales(before, after)).toEqual([{ cause: "lineup", units: units(after) }]);
  });

  it("jeder Käufer wird genau einmal gezählt, und eigene Käufer sind die eigenen Verkäufe", () => {
    const s = snapshot([firm(PLAYER_ID, 400), firm("ibm", 500), firm("atari", 300)]);
    for (const seg of MARKET_SEGMENTS) {
      const f = customerFlow(s, PLAYER_ID, seg);
      const sum = f.own + f.unaware + f.nothing + Object.values(f.others).reduce((a, b) => a + b, 0);
      expect(sum).toBe(f.buyers);
      expect(Math.abs(f.own - resolveMarket(s).units[PLAYER_ID].d[seg])).toBeLessThanOrEqual(1);
    }
    const gamer = customerFlow(s, PLAYER_ID, "gamer");
    expect(gamer.unaware / gamer.buyers).toBeCloseTo(0.4, 3);
    expect(gamer.others.atari).toBeGreaterThan(gamer.others.ibm);
  });
});

describe("Marktbericht und Abrechnung", () => {
  it("zählt genau die Verkäufe aller Firmen und vergleicht mit dem Vorjahr", async () => {
    const values: Record<string, number> = {};
    await watch(1, "normal", 12, (g, r) => {
      const m = r.marketData!;
      const rivals = r.updatedCompetitors.flatMap((c: any) => c.books ? [c.books] : []);
      expect(m.units).toBe(r.quarterResults.totalUnitsSold + rivals.reduce((s: number, b: any) => s + b.units, 0));
      // Großaufträge stehen in den Büchern der Firmen, aber nicht im Marktbericht.
      const orders = (r.quarterResults.bigOrder?.revenue ?? 0) + (g.competitors ?? []).reduce((s: number, c: any) => s + (c.bigOrder ? c.bigOrder.units * c.bigOrder.price : 0), 0);
      expect(Math.abs(m.value + orders - r.quarterResults.totalRevenue - rivals.reduce((s: number, b: any) => s + b.revenue, 0))).toBeLessThan(10);
      values[`${g.year}/${g.quarter}`] = m.value;
      const yearAgo = values[`${g.year - 1}/${g.quarter}`];
      if (yearAgo) expect(m.growth).toBeCloseTo(m.value / yearAgo - 1, 9); else expect(m.growth).toBeNull();
    });
  });

  it("Einnahmen minus angezeigte Ausgaben ergeben die Veränderung der Kasse", async () => {
    await watch(2, "normal", 40, (g, r) => {
      const q = r.quarterResults;
      const spent = Object.values(q.expenses as Record<string, number>).reduce((s, n) => s + n, 0);
      expect(Math.abs(q.totalRevenue + q.licenseIncome + q.chipFee - spent - q.netCashFlow)).toBeLessThan(2);
      if (g.company.lastQuarterExpenses) expect(q.previous.netCashFlow).toBe(g.company.lastQuarterNetCashFlow);
    });
  }, 20_000);
});
