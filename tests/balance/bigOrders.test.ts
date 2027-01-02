// Großaufträge: Regeln auf der echten Quartalsberechnung, und dass jede Antwort ihren Platz hat.

import { beforeAll, describe, expect, it } from "vitest";
import {
  answerOrder, FIRST_YEAR, nextQuarterOf, orderGaps, orderOutlook, PENALTY, raised, rivalFor, supplierOf, type OrderAnswer, type OrderTerms,
} from "@/lib/game/BigOrders";
import { accountOf } from "@/lib/game/Account";
import { deskItems } from "@/lib/game/Desk";
import { nextQuarter } from "@/lib/game/Difficulty";
import { forecastQuarter } from "@/lib/game/Forecast";
import { GameMechanics } from "@/lib/game/GameMechanics";
import { planProduction } from "@/lib/game/Production";
import { PATTERN, playGame, TECH_LEADER, type Game } from "./bots";

const copy = <T>(x: T): T => structuredClone(x);
const turn = async (g: Game) => {
  const r = await GameMechanics.processQuarterTurn(copy(g));
  return { ...r, next: { ...r.updatedGameState, ...nextQuarter(g.year, g.quarter), competitors: r.updatedCompetitors } as Game };
};

/** Stand einer Firma mit zwei Jahren Erfahrung, und ein Auftrag, den ihr Gerät erfüllt. */
let base: Game;
let fitting: OrderTerms;
let seen: { year: number; quarter: number; offer: boolean; due: boolean }[];
beforeAll(async () => {
  seen = [];
  await playGame({
    name: "Beobachter", play: async (g, n) => {
      await PATTERN.play(g, n);
      seen.push({ year: g.year, quarter: g.quarter, offer: !!g.bigOrders?.offer, due: !!g.bigOrders?.due });
      if (g.year === 1986 && g.quarter === 1) base = copy(g);
    },
  }, "normal", "auftrag");
  fitting = { client: "agency", segment: "business", units: 500, price: 3000, appeal: 30, display: false, ...nextQuarter(1986, 1) };
}, 30_000);

const offered = (answer?: OrderAnswer, terms: Partial<OrderTerms> = {}): Game => ({ ...copy(base), bigOrders: { offer: { ...fitting, ...terms, answer }, last: 0 } });

describe("Großaufträge", () => {
  it(`kommen ab ${FIRST_YEAR}, etwa jedes zweite Quartal und nie doppelt`, () => {
    expect(seen.filter(s => s.year < FIRST_YEAR && s.offer)).toEqual([]);
    const count = seen.filter(s => s.offer).length;
    expect(count).toBeGreaterThanOrEqual(12);
    expect(count).toBeLessThanOrEqual(18);
    expect(seen.filter((s, i) => s.offer && (s.due || seen[i - 1]?.offer))).toEqual([]);
  });

  it("derselbe Stand bringt dieselbe Anfrage", async () => {
    const [a, b] = [await turn(base), await turn(base)];
    expect(a.next.bigOrders).toEqual(b.next.bigOrders);
  });

  it("angenommen wird im nächsten Quartal geliefert: Erlös, Posten und Ruf", async () => {
    const won = await turn(offered("accept"));
    expect(won.quarterResults.orderOutcome).toMatchObject({ answer: "accept", won: true, rival: null });
    expect(won.next.bigOrders.due).toEqual(fitting);
    const before = { ...won.next, bigOrders: { last: 0 } };
    const [kept, without] = [await turn(won.next), await turn(before)];
    const order = kept.quarterResults.bigOrder;
    expect(order).toMatchObject({ delivered: 500, revenue: 1_500_000, penalty: 0 });
    expect(kept.next.company.segmentReputation.business).toBeGreaterThan(without.next.company.segmentReputation.business);
    expect(accountOf(kept.next).income).toContainEqual(["bigOrders", 1_500_000]);
    // Der Auftrag zählt nicht als Erfolg am Markt.
    expect(kept.next.unitHistory.at(-1)).toBe(kept.quarterResults.totalUnitsSold);
    expect(kept.next.bigOrders.due).toBeUndefined();
  });

  it("der genannte Gewinn trifft ein", async () => {
    const g = offered("accept");
    const o = orderOutlook(g, fitting, nextQuarterOf((await forecastQuarter(g))!));
    const { quarterResults } = await turn((await turn(g)).next);
    expect(Math.abs(quarterResults.bigOrder.profit / o.gain! - 1)).toBeLessThan(0.1);
  });

  it("fertig oder nicht: Das Blatt sagt für jeden Stand der Entwicklung, was wirklich geliefert wird", async () => {
    const supplier = supplierOf(base.models.filter(m => m.status === "released") as never[], fitting) as unknown as Game["models"][number];
    for (const developmentProgress of [0, 25, 50, 75, 99]) for (const developmentTime of [1, 2]) for (const development of [0, 15_000, 60_000]) {
      const g = { ...offered("accept"), models: [{ ...copy(supplier), status: "development", developmentProgress, developmentTime, stock: 0 }] } as Game;
      g.budget = { ...g.budget, development };
      const o = orderOutlook(g, fitting, nextQuarterOf((await forecastQuarter(g))!));
      const { quarterResults } = await turn((await turn(g)).next);
      expect([developmentProgress, developmentTime, development, quarterResults.bigOrder.delivered > 0])
        .toEqual([developmentProgress, developmentTime, development, o.supplier !== null]);
    }
  }, 30_000);

  it("eigene Linien bauen mit: keine Warnung, wenn ihre Plätze reichen", async () => {
    const g = offered("accept", { units: 4000 });
    g.company = { ...g.company, cash: 50_000_000 };
    g.capacity = { contract: 1000, history: [], lines: 1, building: [1] };
    expect(orderOutlook(g, g.bigOrders!.offer!, nextQuarterOf((await forecastQuarter(g))!)).short).toBe(0);
    expect((await turn((await turn(g)).next)).quarterResults.bigOrder).toMatchObject({ delivered: 4000, penalty: 0 });
  });

  it("knappe Teile: Die genannte Fehlmenge trifft ein, samt Strafe", async () => {
    const g = { ...offered("accept", { units: 12_000, year: 1988, quarter: 3 }), year: 1988, quarter: 2 } as Game;
    g.company = { ...g.company, cash: 200_000_000 };
    g.unitHistory = [4000, 4000, 4000, 4000];
    g.capacity = { contract: 1000, history: [], lines: 20, building: [] };
    g.supply = undefined;
    const o = orderOutlook(g, g.bigOrders!.offer!, nextQuarterOf((await forecastQuarter(g))!));
    const { bigOrder: real } = (await turn((await turn(g)).next)).quarterResults;
    expect(o.scarce).toBe(true);
    expect(real.delivered).toBeLessThan(real.units);
    expect(Math.abs(real.units - real.delivered - o.short)).toBeLessThan(real.units * 0.1);
    expect(Math.abs(real.profit - o.gain!)).toBeLessThan(real.units * real.price * 0.1);
  });

  it("was fehlt, kostet Strafe und Ruf", async () => {
    const won = await turn(offered("accept", { appeal: 100, sturdy: 100 }));
    const without = await turn({ ...won.next, bigOrders: { last: 0 } });
    const broken = await turn(won.next);
    expect(broken.quarterResults.bigOrder).toMatchObject({ device: null, delivered: 0, penalty: 1_500_000 * PENALTY });
    expect(broken.quarterResults.expenses.orderPenalty).toBe(450_000);
    expect(broken.quarterResults.netCashFlow).toBeCloseTo(without.quarterResults.netCashFlow - 450_000, -2);
    expect(broken.next.company.segmentReputation.business).toBeLessThan(without.next.company.segmentReputation.business - 10);
  });

  it("abgelehnt oder unbeantwortet geht er an einen Rivalen, der daran verdient", async () => {
    for (const answer of ["decline", undefined] as const) {
      const lost = await turn(offered(answer));
      const id = lost.quarterResults.orderOutcome.rival;
      expect(id).toBe(rivalFor(base.competitors, fitting)!.rival.id);
      const taker = (g: Game) => g.competitors.find((c: { id: string }) => c.id === id);
      const without = copy(lost.next);
      taker(without).bigOrder = undefined;
      expect(taker(lost.next).bigOrder).toMatchObject({ units: 500, price: 3000 });
      const [rich, poor] = [taker((await turn(lost.next)).next), taker((await turn(without)).next)];
      expect(rich.books.profit).toBeGreaterThan(poor.books.profit);
      expect(rich.bigOrder).toBeUndefined();
    }
  });

  it("mehr verlangen gelingt so oft, wie die angezeigte Chance sagt", async () => {
    const g = offered("more");
    const { chance } = orderOutlook(g, fitting, nextQuarterOf((await forecastQuarter(g))!));
    let won = 0;
    const tries = 120;
    for (let i = 0; i < tries; i++) {
      const { quarterResults: q, next } = await turn({ ...g, seedSalt: `mehr-${i}` });
      if (q.orderOutcome.won) { won++; expect(next.bigOrders.due.price).toBe(raised(fitting).price); }
    }
    expect(Math.abs(won / tries - chance)).toBeLessThan(0.15);
  }, 30_000);

  it("Ansprüche: Technik, Bildschirm und Gehäuse zählen; geliefert wird mit dem günstigsten passenden Gerät", () => {
    const plain = { cpu: "Zilog Z80", gpu: "MOS VIC", ram: "16KB RAM", sound: "PC Speaker", accessories: [], case: { id: "x", quality: 60 } };
    expect(orderGaps(plain as never, { ...fitting, appeal: 90, display: true, sturdy: 70 })).toEqual(["appeal", "display", "sturdy"]);
    expect(orderGaps({ ...plain, case: { id: "compact-mini", quality: 80 } } as never, { ...fitting, appeal: 5, display: true, sturdy: 70 })).toEqual([]);
    const better = { ...plain, ram: "64KB RAM" };
    expect(supplierOf([better, plain] as never[], { ...fitting, appeal: 5 })).toBe(plain as never);
  });

  it("Zugesagtes wird vor allem anderen gebaut", () => {
    const orders = [{ id: "a", wanted: 100, material: 10 }, { id: "b", wanted: 150, promised: 50, material: 10 }];
    const built = (units: number) => [...planProduction(orders, Infinity, { units, lineUnits: 0 }).units.values()];
    expect(built(500)).toEqual([100, 150]);
    expect(built(150)).toEqual([50, 100]);
    expect(built(40)).toEqual([0, 40]);
    // Auch bei knappem Geld: 30 Geräte zu je 10,80 $.
    expect([...planProduction(orders, 325, { units: 500, lineUnits: 0 }).units.values()]).toEqual([0, 30]);
  });

  it("die Anfrage liegt auf dem Schreibtisch, bis sie beantwortet ist", async () => {
    const open = offered();
    const ids = async (g: Game) => deskItems(g, await forecastQuarter(g)).map(i => i.id);
    expect(await ids(open)).toContain("order");
    expect(await ids(answerOrder(open, "decline"))).not.toContain("order");
  });

  it("jede Antwort ist manchmal die beste", async () => {
    const answers: Record<string, number> = { accept: 0, more: 0, decline: 0 };
    for (const seed of ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7"]) {
      for (const q of (await playGame(TECH_LEADER, "normal", seed)).quarters) if (q.orderOutcome) answers[q.orderOutcome.answer]++;
    }
    const all = answers.accept + answers.more + answers.decline;
    for (const n of Object.values(answers)) expect(n / all).toBeGreaterThan(0.08);
  }, 60_000);
});
