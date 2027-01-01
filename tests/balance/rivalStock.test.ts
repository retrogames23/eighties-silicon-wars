// Rivalen produzieren nach denselben Regeln wie der Spieler: vorab bezahlt, mit Lager, ausverkaufbar.

import { describe, it, expect } from "vitest";
import { GameMechanics, type Competitor } from "@/lib/game";
import { EconomyModel } from "@/components/EconomyModel";
import { rivalMaterial, seedRivals } from "@/lib/game/CompetitorAI";
import { newCapacity } from "@/lib/game/Capacity";
import { partsMarket } from "@/lib/game/Supply";
import { rivalValue } from "@/lib/game/CompanyValue";
import { DIFFICULTY_PROFILES } from "@/lib/game/Difficulty";
import { customerFlow, MARKET_SEGMENTS, PLAYER_ID, resolveMarket, type MarketFirm } from "@/lib/game/Market";
import { clearanceValue } from "@/lib/game/Production";
import { explainSales, type MarketSnapshot } from "@/lib/game/SalesAnalysis";
import { newGame, playGame, SENSIBLE_BOTS } from "./bots";

type Any = any;
const at = { year: 1986, quarter: 1 };
const game = (change: (f: Competitor) => Competitor = f => f): Any => ({
  ...newGame("normal", "lager"), ...at,
  competitors: seedRivals(DIFFICULTY_PROFILES.normal, at.year, at.quarter).map(change),
});
const turn = (g: Any) => GameMechanics.processQuarterTurn(g) as Promise<Any>;
const rival = (r: Any, id: string) => r.updatedCompetitors.find((c: Competitor) => c.id === id) as Competitor;
/** Bestellung mit genug Plätzen: Hier geht es nur um Produktion und Lager. */
const ordering = (id: string, plan: number, slots = plan * 3) => (f: Competitor): Competitor =>
  f.id === id ? { ...f, capacity: newCapacity(slots), models: f.models.map(m => ({ ...m, productionPlan: plan })) } : f;
const unitCost = (m: Competitor["models"][number]) =>
  EconomyModel.productionCost(rivalMaterial(m.spec!, at.year, at.quarter)) * partsMarket(DIFFICULTY_PROFILES.normal, at.year, at.quarter, game(f => f).seedSalt).index;

describe("Rivalen mit Lager", () => {
  it("bezahlen alles Gebaute, nicht nur das Verkaufte; der Rest liegt im Lager", async () => {
    const g = game(ordering("ibm", 50_000));
    const before = g.competitors.find((c: Competitor) => c.id === "ibm") as Competitor;
    const after = rival(await turn(g), "ibm");
    const shipping = after.books!.units * EconomyModel.shippingCost(at.year);
    const built = before.models.reduce((s, m) => s + 50_000 * unitCost(m), 0);
    expect(after.books!.production / (built + shipping)).toBeCloseTo(1, 4);
    expect(after.books!.storage).toBeGreaterThan(0);
    const kept = after.models.filter(m => before.models.some(b => b.name === m.name));
    expect(kept.length).toBeGreaterThan(0);
    for (const m of kept) expect(m.stock).toBe(50_000 - m.unitsSold);
  });

  it("verkaufen nie mehr, als sie haben — ihre Kunden kaufen dann auch beim Spieler", async () => {
    const plenty = await turn(game(f => ordering(f.id, 200_000)({ ...f, cash: 1e10 })));
    const empty = await turn(game(f => ordering(f.id, 0)(f)));
    expect(empty.updatedCompetitors.every((c: Competitor) => c.books!.units === 0)).toBe(true);
    expect(empty.updatedCompetitors.every((c: Competitor) => c.models[0].soldOut || c.moves!.some(m => m.kind === "new_model"))).toBe(true);
    const tight = rival(await turn(game(ordering("commodore", 100))), "commodore");
    expect(tight.books!.units).toBeLessThanOrEqual(300);
    expect(plenty.updatedCompetitors.some((c: Competitor) => c.books!.units > 300)).toBe(true);
  });

  it("können nur bauen, was Kasse und Kreditlinie hergeben", async () => {
    const poor = (f: Competitor): Competitor => ordering("atari", 100_000, 20_000)(f.id === "atari" ? { ...f, cash: 1_000_000 } : f);
    const after = rival(await turn(game(poor)), "atari");
    const line = 3 * 250_000 * EconomyModel.getInflationFactor(at.year);
    const shipping = after.books!.units * EconomyModel.shippingCost(at.year);
    expect(after.books!.production - shipping).toBeLessThanOrEqual(1_000_000 + line + 1);
    expect(after.books!.production - shipping).toBeGreaterThan(1_000_000);
  });

  it("geben bei vollem Lager befristet Rabatt, nennen den Grund und bestellen weniger", async () => {
    const full = rival(await turn(game(ordering("ibm", 50_000))), "ibm");
    const sale = full.moves!.find(m => m.kind === "clearance_sale")!;
    expect(sale.reason).toBe("full_stock");
    expect(sale.to!).toBeLessThan(sale.from!);
    const model = full.models.find(m => m.name === sale.model)!;
    expect(model.price).toBe(sale.to);
    expect(model.listPrice).toBe(sale.from);
    expect(model.productionPlan).toBe(0);
  });

  it("ein Lager zählt im Firmenwert wie beim Spieler: zum Preis des Restpostenhändlers", async () => {
    const full = rival(await turn(game(ordering("ibm", 50_000))), "ibm");
    const bare = { ...full, models: full.models.map(m => ({ ...m, stock: 0 })) };
    expect(clearanceValue(full.models)).toBeGreaterThan(0);
    expect(Math.abs(rivalValue(full) - rivalValue(bare) - clearanceValue(full.models))).toBeLessThanOrEqual(1);
  });

  it("planen im normalen Spielverlauf weder ständig zu knapp noch auf Halde", async () => {
    let quarters = 0, soldOut = 0, stock = 0, units = 0;
    await playGame({ name: "beobachter", play: async (g: Any, t: Any) => {
      for (const f of (g.competitors ?? []) as Competitor[]) if (f.books && f.status !== "bankrupt") {
        quarters++; soldOut += Number(!!f.models[0].soldOut); units += f.books.units;
        stock += f.models.reduce((s, m) => s + (m.stock ?? 0), 0);
      }
      await SENSIBLE_BOTS[1].play(g, t);
    } }, "normal", "planung");
    expect(soldOut).toBeGreaterThan(0);
    expect(soldOut / quarters).toBeLessThan(0.4);
    expect(stock / units).toBeGreaterThan(0.02);
    expect(stock / units).toBeLessThan(0.5);
  });

  it("ausverkaufte Rivalen sind in der Verkaufsanalyse eine eigene Ursache, und die Summe stimmt", () => {
    const device = { cpu: "MOS 6502", gpu: "Commodore VIC-II", ram: "64KB RAM", sound: "SID 6581", price: 400, releaseYear: 1983, releaseQuarter: 1 };
    const firm = (id: string, stock?: number): MarketFirm => ({
      id, awareness: 0.6, reputation: { gamer: 50, business: 50, workstation: 50 },
      devices: [{ id: "d", device, ...(stock !== undefined && { stock }) }],
    });
    const quarter = (player?: number, ibm?: number): MarketSnapshot => ({
      year: 1983, quarter: 2, seed: 1, demand: { gamer: 1, business: 1, workstation: 1 }, firms: [firm(PLAYER_ID, player), firm("ibm", ibm)],
    });
    const units = (s: MarketSnapshot) =>
      Object.values(resolveMarket(s).units[PLAYER_ID]).reduce((n, d) => n + d.gamer + d.business + d.workstation, 0);
    const free = units(quarter());
    const gain = units(quarter(undefined, 10)) - free;
    expect(gain).toBeGreaterThan(100);
    expect(explainSales(quarter(), quarter(undefined, 10))).toEqual([{ cause: "rivalsSoldOut", units: gain }]);
    expect(explainSales(quarter(undefined, 10), quarter())).toEqual([{ cause: "rivalsSoldOut", units: -gain }]);
    for (const seg of MARKET_SEGMENTS) {
      const s = quarter(150, 10);
      expect(customerFlow(s, PLAYER_ID, seg).own).toBe(resolveMarket(s).units[PLAYER_ID].d[seg]);
    }
    // Ist auch das eigene Lager leer, bleibt der Zulauf aus: beide Wirkungen einzeln, zusammen exakt.
    const both = explainSales(quarter(), quarter(free, 10));
    expect(both.find(c => c.cause === "rivalsSoldOut")!.units).toBe(gain);
    expect(both.find(c => c.cause === "soldOut")!.units).toBe(-gain);
  });
});
