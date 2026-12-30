// Der gemeinsame Markt: Käufer wählen zwischen allen Geräten und dem Nichtkauf.

import { describe, it, expect } from "vitest";
import { GameMechanics } from "@/lib/game";
import { getCompetitorsAt } from "@/lib/game/CompetitorAI";
import { DIFFICULTY_PROFILES, quarterIndex } from "@/lib/game/Difficulty";
import {
  awarenessToReach, baseBuyers, MARKET_SEGMENTS, nextAwareness, recommendPrice, resolveMarket, soloInterest,
  type MarketDevice, type MarketFirm,
} from "@/lib/game/Market";
import { trailingShares } from "@/lib/game/MarketShare";
import { newGame, playGame, SENSIBLE_BOTS } from "./bots";

const YEAR = 1985, QUARTER = 2;
const device = (over: Partial<MarketDevice> = {}): MarketDevice => ({
  cpu: "Intel 8086", gpu: "Commodore VIC-II", ram: "64KB RAM", sound: "SID 6581",
  accessories: ['Diskettenlaufwerk 5.25"'], price: 800, releaseYear: 1985, releaseQuarter: 1, ...over,
});
const better: Partial<MarketDevice> = { cpu: "Intel 80286", ram: "256KB RAM" };
const firm = (id: string, devices: MarketDevice[], over: Partial<MarketFirm> = {}): MarketFirm => ({
  id, awareness: 0.7, reputation: { gamer: 50, business: 50, workstation: 50 },
  devices: devices.map((d, i) => ({ id: `${id}${i}`, device: d })), ...over,
});
const run = (firms: MarketFirm[], seed = 1) =>
  resolveMarket({ year: YEAR, quarter: QUARTER, firms, seed, demand: { gamer: 1, business: 1, workstation: 1 } });
const sold = (r: ReturnType<typeof run>, id: string) =>
  Object.values(r.units[id]).reduce((s, u) => s + u.gamer + u.business + u.workstation, 0);

describe("Rivalen und Spieler teilen sich dieselben Käufer", () => {
  it("ein besseres Rivalengerät kostet messbar Kunden", () => {
    const before = run([firm("ich", [device()]), firm("rivale", [device()])]);
    const after = run([firm("ich", [device()]), firm("rivale", [device(better)])]);
    expect(sold(after, "rivale")).toBeGreaterThan(sold(before, "rivale") * 1.1);
    expect(sold(after, "ich")).toBeLessThan(sold(before, "ich") * 0.95);
  });

  it("ein besseres eigenes Gerät kostet den Rivalen Kunden", () => {
    const before = run([firm("ich", [device()]), firm("rivale", [device()])]);
    const after = run([firm("ich", [device(better)]), firm("rivale", [device()])]);
    expect(sold(after, "rivale")).toBeLessThan(sold(before, "rivale") * 0.95);
  });

  it("eine Preissenkung des Rivalen kostet Kunden", () => {
    const before = run([firm("ich", [device()]), firm("rivale", [device()])]);
    const after = run([firm("ich", [device()]), firm("rivale", [device({ price: 600 })])]);
    expect(sold(after, "ich")).toBeLessThan(sold(before, "ich"));
  });

  it("auch in der echten Runde: gleiche Partie, gutes Gerät des Spielers, weniger Verkäufe der Rivalen", async () => {
    const play = async (withDevice: boolean) => {
      const g = newGame("normal", "x");
      g.year = YEAR; g.quarter = QUARTER;
      g.company = { ...g.company, brandAwareness: 70 };
      if (withDevice) g.models = [{ ...device(better), id: "m", name: "M", status: "released", developmentCost: 0, performance: 50 }] as any;
      const r = await GameMechanics.processQuarterTurn(g, []);
      return Object.values(r.updatedGameState.rivalUnitHistory as Record<string, number[]>).reduce((s, u) => s + u.at(-1)!, 0);
    };
    expect(await play(true)).toBeLessThan(await play(false) * 0.95);
  });
});

describe("Marktregeln", () => {
  it("es wird nie mehr verkauft, als Käufer da sind", () => {
    const r = run(Array.from({ length: 12 }, (_, i) => firm(`f${i}`, [device(better), device({ price: 200 })], { awareness: 1 })));
    for (const seg of MARKET_SEGMENTS) {
      const units = Object.values(r.units).flatMap(f => Object.values(f)).reduce((s, u) => s + u[seg], 0);
      expect(units + r.undecided[seg]).toBe(r.buyers[seg]);
      expect(r.undecided[seg]).toBeGreaterThanOrEqual(0);
    }
  });

  it("Interesse sinkt mit dem Preis und verschwindet bei Fantasiepreisen", () => {
    for (const seg of MARKET_SEGMENTS) {
      let last = 1;
      // Unter einem Fünftel des üblichen Höchstpreises misstrauen Profis dem Gerät.
      for (let price = 2500; price < 100_000; price += 500) {
        const i = soloInterest(device({ price }), seg, 1988, 1);
        expect(i).toBeLessThanOrEqual(last);
        last = i;
      }
      expect(last).toBeLessThan(0.0001);
    }
  });

  it("dasselbe Gerät fünfmal anzubieten bringt kaum mehr als einmal", () => {
    const one = sold(run([firm("ich", [device()]), firm("rivale", [device()])]), "ich");
    const five = sold(run([firm("ich", Array(5).fill(device())), firm("rivale", [device()])]), "ich");
    expect(five).toBeLessThan(one * 1.5);
  });

  it("alte Geräte verkaufen sich schlechter als neue", () => {
    const old = soloInterest(device({ releaseYear: 1983 }), "gamer", YEAR, QUARTER);
    expect(old).toBeLessThan(soloInterest(device(), "gamer", YEAR, QUARTER) * 0.8);
  });

  it("gleiche Eingaben ergeben das gleiche Ergebnis", () => {
    const firms = [firm("ich", [device()]), firm("rivale", [device(better)])];
    expect(run(firms, 7)).toEqual(run(firms, 7));
  });
});

describe("Bekanntheit", () => {
  it("unbekannte Marken erreichen nur wenige Käufer", () => {
    const units = (points: number) => sold(run([firm("ich", [device()], { awareness: awarenessToReach(points) })]), "ich");
    expect(units(0)).toBeGreaterThan(0);
    expect(units(0)).toBeLessThan(units(60) / 5);
    const buyers = MARKET_SEGMENTS.reduce((s, seg) => s + baseBuyers(seg, YEAR, QUARTER), 0);
    expect(units(0)).toBeLessThan(buyers * awarenessToReach(0));
  });

  it("Werbung baut sie mit abnehmender Wirkung auf, ohne Werbung sinkt sie", () => {
    const after = (marketing: number, points = 30) => nextAwareness({ points, marketing, halfEffectBudget: 250_000, buyersShare: 0 });
    expect(after(0)).toBeLessThan(30);
    expect(after(200_000)).toBeGreaterThan(30);
    expect(after(400_000) - after(200_000)).toBeLessThan(after(200_000) - after(0));
    expect(after(1e12, 100)).toBeLessThanOrEqual(100);
  });
});

describe("Rivalen", () => {
  const at = (level: "easy" | "normal" | "hard", year: number, wars: any[] = []) =>
    getCompetitorsAt(DIFFICULTY_PROFILES[level], year, 4, wars);

  it("haben immer Geräte aus echten Bauteilen im Angebot", () => {
    for (const level of ["easy", "normal", "hard"] as const) for (let y = 1983; y <= 1992; y++) for (const c of at(level, y)) {
      expect(c.models.length).toBeGreaterThan(0);
      for (const m of c.models) {
        expect(m.price).toBeGreaterThan(0);
        expect([1, 2, 3, 4]).toContain(m.releaseQuarter);
        expect(m.spec!.cpu).toBeTruthy();
      }
    }
  });

  it("senken im Preiskrieg wirklich die Preise", () => {
    const now = quarterIndex(1987, 4);
    const war = [{ segment: "business", firmId: "ibm", startIdx: now, endIdx: now + 3 }];
    const price = (wars: any[]) => at("normal", 1987, wars).find(c => c.id === "ibm")!.models[0].price;
    expect(price(war)).toBeLessThan(price([]) * 0.8);
  });
});

describe("Marktanteile und Preisempfehlung", () => {
  it("alte Spielstände ohne Verkäufe der Rivalen vergleichen nur gemeinsame Quartale", () => {
    expect(trailingShares([900, 900, 100], { ibm: [100] })).toEqual({ player: 50, rivals: { ibm: 50 } });
    expect(trailingShares([900], {}).player).toBe(0);
  });

  it("ein alter Spielstand läuft weiter", async () => {
    const { game } = { game: newGame("normal", "alt") } as any;
    Object.assign(game, { year: 1986, unitHistory: [500, 600], competitors: [{ id: "ibm", name: "IBM", marketShare: 40, reputation: 80, models: [{ name: "PC", price: 4995, performance: 20, unitsSold: 5, releaseQuarter: 1, releaseYear: 1985 }] }] });
    const r = await GameMechanics.processQuarterTurn(game, game.competitors);
    expect(r.quarterResults.marketShareChange).toBe(0);
    expect(r.updatedCompetitors.every((c: any) => c.models.every((m: any) => m.spec))).toBe(true);
  });

  it("die Empfehlung deckt die Kosten und ist verkäuflich", () => {
    const price = recommendPrice(device(), 300, YEAR, QUARTER);
    expect(price).toBeGreaterThan(330);
    expect(soloInterest(device({ price }), "gamer", YEAR, QUARTER)).toBeGreaterThan(0.05);
  });

  it("die Verkäufe der Rivalen folgen den Käufern statt dem Kalender", async () => {
    const a = await playGame(SENSIBLE_BOTS[0], "normal", "s");
    const b = await playGame(SENSIBLE_BOTS[2], "normal", "s");
    expect(a.game.rivalUnitHistory).not.toEqual(b.game.rivalUnitHistory);
  });
});
