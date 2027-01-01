// Gehäuse: Jedes ist in einer Partie baubar, wirkt auf die Verkäufe und ist für irgendein Gerät die beste Wahl.
import { describe, expect, it } from "vitest";
import { EconomyModel } from "@/components/EconomyModel";
import { COMPUTER_CASE_DEFS, isCaseAvailable } from "@/data/computerCases";
import { FINAL_YEAR } from "@/lib/game/GameEnd";
import { baseBuyers, MARKET_SEGMENTS, ORDINARY_CASE, soloInterest, type MarketDevice, type MarketSegment } from "@/lib/game/Market";
import { draftSpec, draftUnitCost } from "@/lib/game/ModelFactory";
import { explainSales, type MarketSnapshot } from "@/lib/game/SalesAnalysis";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";
import de from "../public/locales/de/hardware.json";
import en from "../public/locales/en/hardware.json";

const YEAR = 1987, QUARTER = 2;
const device = (look?: { design: number; quality: number }): MarketDevice => ({
  cpu: "Intel 80286", gpu: "VGA Graphics", ram: "512KB RAM", sound: "AdLib", accessories: ["Festplatte 20MB"],
  price: 1200, releaseYear: YEAR, releaseQuarter: QUARTER, case: look,
});
const interest = (segment: MarketSegment, look?: { design: number; quality: number }) => soloInterest(device(look), segment, YEAR, QUARTER);

/** Gewinn je Quartal ohne Konkurrenz beim besten Preis. */
function bestProfit(parts: HardwareComponent[], look: { design: number; quality: number; price: number }, segments: readonly MarketSegment[], year: number): number {
  const cost = EconomyModel.costPerSale(draftUnitCost(parts, look.price, year, QUARTER), year);
  return Math.max(...Array.from({ length: 60 }, (_, i) => cost * (1.1 + i * 0.05)).map(price =>
    (price * (1 - EconomyModel.ADMIN_SHARE) - cost) * segments.reduce((sum, s) =>
      sum + baseBuyers(s, year, QUARTER) * soloInterest({ ...draftSpec(parts), case: look, price, releaseYear: year, releaseQuarter: QUARTER }, s, year, QUARTER), 0)));
}

describe("Gehäuse", () => {
  it("sind alle spätestens ein Jahr vor Spielende zu haben", () => {
    for (const def of COMPUTER_CASE_DEFS) expect({ id: def.id, da: isCaseAvailable(def, FINAL_YEAR - 1, 4) }).toEqual({ id: def.id, da: true });
  });

  it("heißen in beiden Sprachen etwas", () => {
    for (const { cases } of [de, en]) {
      const keys = COMPUTER_CASE_DEFS.map(d => d.nameKey.split(".")[1]).sort();
      expect(Object.keys(cases).sort()).toEqual(keys);
    }
  });

  it("Spieler achten auf das Design, Büros und Profis auf die Verarbeitung", () => {
    const pretty = { design: 90, quality: ORDINARY_CASE }, sturdy = { design: ORDINARY_CASE, quality: 90 };
    expect(interest("gamer", pretty)).toBeGreaterThan(interest("gamer"));
    expect(interest("gamer", sturdy)).toBe(interest("gamer"));
    for (const s of ["business", "workstation"] as const) {
      expect(interest(s, sturdy)).toBeGreaterThan(interest(s));
      expect(interest(s, pretty)).toBe(interest(s));
    }
  });

  it("ohne Angabe gilt ein gewöhnliches Gehäuse", () => {
    for (const s of MARKET_SEGMENTS) expect(interest(s, { design: ORDINARY_CASE, quality: ORDINARY_CASE })).toBe(interest(s));
  });

  it("jedes ist für irgendein Gerät die beste Wahl, keines für alle", () => {
    const best = new Set<string>();
    for (let year = 1983; year < FINAL_YEAR; year++) for (const level of [0, 0.5, 1]) {
      const parts = (["cpu", "gpu", "memory", "sound", "storage", "display"] as const).flatMap(type => {
        const list = HardwareManager.getAvailableComponents(year, QUARTER, []).filter(c => c.type === type && c.available).sort((a, b) => a.cost - b.cost);
        return list.length ? [list[Math.round((list.length - 1) * level)]] : [];
      });
      const winners = [["gamer"], ["business"], ["gamer", "business"]].map(segments => COMPUTER_CASE_DEFS
        .filter(c => isCaseAvailable(c, year, QUARTER))
        .map(c => ({ id: c.id, profit: bestProfit(parts, c, segments as MarketSegment[], year) }))
        .sort((a, b) => b.profit - a.profit)[0].id);
      winners.forEach(id => best.add(id));
    }
    expect([...best].sort()).toEqual(COMPUTER_CASE_DEFS.map(c => c.id).sort());
  });

  it("die Ursachen der Verkäufe gehen auch mit Gehäuse genau auf", () => {
    const snapshot = (look?: { design: number; quality: number }): MarketSnapshot => ({
      year: YEAR, quarter: QUARTER, seed: 1, demand: { gamer: 1, business: 1, workstation: 1 },
      firms: [{ id: "player", awareness: 0.6, reputation: { gamer: 50, business: 50, workstation: 50 }, devices: [{ id: look ? "neu" : "alt", device: device(look) }] }],
    });
    const changes = explainSales(snapshot(), snapshot({ design: 90, quality: 90 }));
    expect(changes.map(c => c.cause)).toEqual(["lineup"]);
    expect(changes[0].units).toBeGreaterThan(0);
  });
});
