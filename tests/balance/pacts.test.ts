// Abkommen: Regeln auf der echten Quartalsberechnung, und dass jede Antwort ihren Platz hat.

import { beforeAll, describe, expect, it } from "vitest";
import { accountOf } from "@/lib/game/Account";
import { deskItems } from "@/lib/game/Desk";
import { nextQuarter } from "@/lib/game/Difficulty";
import { forecastQuarter } from "@/lib/game/Forecast";
import { GameMechanics } from "@/lib/game/GameMechanics";
import { answerPact, FIRST_YEAR, knownChips, moreChance, pactOutlook, partsShelf, raisedFee, takerOf, TERM, type PactAnswer, type PactTerms } from "@/lib/game/Pacts";
import { turnNotes } from "@/lib/game/ReportStory";
import type { CustomChip } from "@/lib/game/types";
import { HardwareManager } from "@/utils/HardwareManager";
import { PATTERN, playGame, TECH_LEADER, type Game } from "./bots";

const copy = <T>(x: T): T => structuredClone(x);
const turn = async (g: Game) => {
  const r = await GameMechanics.processQuarterTurn(copy(g));
  return { ...r, next: { ...r.updatedGameState, ...nextQuarter(g.year, g.quarter), competitors: r.updatedCompetitors } as Game };
};
const rivalIn = (g: Game, id: string) => g.competitors.find((c: { id: string }) => c.id === id);

/** Stand einer Firma mit drei Jahren Erfahrung. */
let base: Game;
let seen: { year: number; order: boolean; kind?: string }[];
beforeAll(async () => {
  seen = [];
  await playGame({
    name: "Beobachter", play: async (g, n) => {
      await PATTERN.play(g, n);
      seen.push({ year: g.year, order: !!g.bigOrders?.offer, kind: g.pacts?.offer?.kind });
      if (g.year === 1987 && g.quarter === 1) base = { ...copy(g), customChips: [], bigOrders: { last: 9999 }, pacts: { last: 9999 } };
    },
  }, "normal", "abkommen");
}, 30_000);

const chip: CustomChip = {
  id: "test", name: "Testbild GPU-1987", type: "gpu", performance: 58, cost: 250, developedYear: 1987, developedQuarter: 1, exclusiveToPlayer: true,
};
const STAR = HardwareManager.customChipDisplayName(chip);
const SUPPLIER: PactTerms = { kind: "supplier", maker: "motorola", discount: 0.12 };
const LICENCE: PactTerms = { kind: "licence", rival: "atari", chip, fee: 1_000_000 };
const CHIP: PactTerms = { kind: "chip", rival: "atari", chip: { ...chip, royalty: 40, exclusiveToPlayer: false }, price: 900_000 };
const offered = (terms: PactTerms, answer?: PactAnswer): Game => ({
  ...copy(base), ...(terms.kind === "licence" && { customChips: [chip] }), pacts: { ...base.pacts, offer: { ...terms, answer } },
});

describe("Abkommen", () => {
  it(`kommen ab ${FIRST_YEAR}, nicht zu oft und nie neben der Anfrage eines Großkunden`, () => {
    const offers = seen.filter(s => s.kind);
    expect(seen.filter(s => s.year < FIRST_YEAR && s.kind)).toEqual([]);
    expect(seen.filter(s => s.order && s.kind)).toEqual([]);
    expect(offers.length).toBeGreaterThanOrEqual(4);
    expect(offers.length).toBeLessThanOrEqual(10);
  });

  it("derselbe Stand bringt dasselbe Angebot", async () => {
    const open = { ...base, pacts: undefined };
    const [a, b] = [await turn(open), await turn(open)];
    expect(a.next.pacts).toEqual(b.next.pacts);
  });

  it("ein Liefervertrag senkt alle Teilepreise und bindet neue Geräte sechs Quartale an den Prozessor", async () => {
    let g = (await turn(offered(SUPPLIER, "accept"))).next;
    const factor = async (x: Game) => (await turn(x)).quarterResults.supply.costFactor;
    expect(await factor(g) / await factor({ ...g, pacts: { last: 9999 } })).toBeCloseTo(0.88, 2);
    for (let q = 0; q < TERM; q++) {
      const cpus = partsShelf(g).filter(c => c.type === "cpu" && c.available).map(c => c.name);
      expect(cpus).toEqual(["Motorola 68000"]);
      const played = await turn(g);
      expect(played.quarterResults.pactEnded).toBe(q === TERM - 1 ? "motorola" : null);
      g = played.next;
    }
    expect(g.pacts.supplier).toBeUndefined();
    expect(partsShelf(g).filter(c => c.bound)).toEqual([]);
  }, 20_000);

  it("eine verkaufte Lizenz bringt im nächsten Quartal Geld, und der Rivale baut den Chip ein", async () => {
    const sold = await turn(offered(LICENCE, "accept"));
    const without = { ...copy(sold.next), pacts: { last: 9999 } };
    rivalIn(without, "atari").deals = undefined;
    const [paid, plain] = [await turn(sold.next), await turn(without)];
    expect(paid.quarterResults.netCashFlow - plain.quarterResults.netCashFlow).toBeCloseTo(1_000_000, -1);
    expect(rivalIn(plain.next, "atari").cash - rivalIn(paid.next, "atari").cash).toBeGreaterThan(900_000);
    // Einmaliges Geld hebt den Gewinn nicht, nach dem sich der Firmenwert richtet.
    expect(Math.abs(paid.next.profitHistory.at(-1) - plain.next.profitHistory.at(-1))).toBeLessThan(5_000);
    expect(accountOf(paid.next).income).toContainEqual(["chipFee", 1_000_000]);
    const account = accountOf(paid.next);
    expect(Math.abs(account.totalIncome - account.totalExpenses - paid.quarterResults.netCashFlow)).toBeLessThan(10);

    let g = sold.next;
    for (let q = 0; q < 6 && !rivalIn(g, "atari").models.some((m: any) => m.spec.gpu === STAR); q++) g = (await turn(g)).next;
    expect(rivalIn(g, "atari").models.some((m: any) => m.spec.gpu === STAR)).toBe(true);
    // Andere Rivalen bekommen ihn nicht.
    expect(g.competitors.filter((c: any) => c.id !== "atari" && c.models.some((m: any) => m.spec.gpu === STAR))).toEqual([]);
  }, 20_000);

  it("mehr verlangen gelingt so oft, wie die angezeigte Chance sagt", async () => {
    const g = offered(LICENCE, "more"), chance = moreChance(g, LICENCE as never);
    let won = 0;
    const tries = 120;
    for (let i = 0; i < tries; i++) {
      const { quarterResults: q, next } = await turn({ ...g, seedSalt: `mehr-${i}` });
      if (q.pactOutcome.agreed) { won++; expect(next.pacts.payment).toBe(raisedFee(LICENCE as never)); } else expect(next.pacts.payment).toBeUndefined();
    }
    expect(Math.abs(won / tries - chance)).toBeLessThan(0.15);
  }, 30_000);

  it("ein fremder Chip kostet Abgabe je Gerät, die der Rivale bekommt, oder einmal Geld", async () => {
    const [duty, bought] = [(await turn(offered(CHIP, "accept"))).next, (await turn(offered(CHIP, "buy"))).next];
    const price = (g: Game) => partsShelf(g).find(c => c.name === STAR)!.cost;
    expect(price(duty) - price(bought)).toBe(40);
    const paid = await turn(bought), atari = paid.updatedCompetitors.find(c => c.id === "atari")!;
    expect(paid.quarterResults.expenses.chipPurchase).toBe(900_000);
    // Auch beim Rivalen ist das kein laufender Gewinn.
    expect(atari.books!.deals).toBe(900_000);
    expect(atari.profitHistory!.at(-1)).toBe(atari.books!.profit - 900_000);

    const using = copy(duty);
    for (const m of using.models) if (m.status === "released") m.gpu = STAR;
    const free = copy(using);
    free.pacts.chips[0].royalty = 0;
    const [a, b] = [await turn(using), await turn(free)];
    const built = a.quarterResults.modelResults.reduce((s: number, m: any) => s + m.produced, 0);
    expect(built).toBeGreaterThan(0);
    // Ruf und Werbung des Rivalen sind gleich; seine Kasse unterscheidet sich um die Abgabe.
    expect(a.updatedCompetitors.find(c => c.id === "atari")!.books!.deals).toBe(built * 40);
    expect(b.updatedCompetitors.find(c => c.id === "atari")!.books!.deals).toBe(0);
  });

  it("was du ablehnst, nimmt ein anderer Rivale", async () => {
    const taker = takerOf(base, "atari")!.id;
    for (const answer of ["decline", undefined] as const) {
      const lost = await turn(offered(CHIP, answer));
      expect(lost.quarterResults.pactOutcome).toMatchObject({ agreed: false, taker });
      expect(rivalIn(lost.next, taker).chips.at(-1).id).toBe("test");
      expect(partsShelf(lost.next).some(c => c.name === STAR)).toBe(false);
      // Seine Geräte nennen nur den Namen; gerechnet wird trotzdem mit dem echten Chip.
      expect(knownChips(lost.next).map(c => c.id)).toContain("test");
      expect(turnNotes(offered(CHIP, answer), lost as never).some(n => n.kind === "pact" && n.text === "taken")).toBe(true);
    }
  });

  it("das Angebot liegt auf dem Schreibtisch, bis es beantwortet ist, und verrät den Ausgang nicht", async () => {
    const open = offered(LICENCE);
    const ids = async (g: Game) => deskItems(g, await forecastQuarter(g)).map(i => i.id);
    expect(await ids(open)).toContain("pact");
    expect(await ids(answerPact(open, "decline"))).not.toContain("pact");
    expect((await forecastQuarter(answerPact(open, "more")))!.cashFlow).toEqual((await forecastQuarter(open))!.cashFlow);
  });

  it("die Schätzung nennt Ersparnis, Schaden und Abgabe in der richtigen Richtung", () => {
    const supplier = pactOutlook(offered(SUPPLIER), SUPPLIER), licence = pactOutlook(offered(LICENCE), LICENCE), foreign = pactOutlook(offered(CHIP), CHIP);
    expect(supplier.saving).toBeGreaterThan(0);
    expect(supplier.lag).toBeGreaterThan(0);
    expect(supplier.accept).toBe(supplier.saving - supplier.lag);
    expect(licence.accept).toBe(1_000_000 - licence.harm);
    expect(foreign.duty).toBeGreaterThan(0);
    expect(foreign.decline).toBeLessThanOrEqual(0);
  });

  it("jede Antwort ist manchmal die beste", async () => {
    const answers: Record<string, number> = {};
    for (const seed of ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9"]) {
      for (const q of (await playGame(TECH_LEADER, "normal", seed)).quarters) {
        if (q.pactOutcome) { const key = `${q.pactOutcome.terms.kind} ${q.pactOutcome.answer}`; answers[key] = (answers[key] ?? 0) + 1; }
      }
    }
    for (const key of ["supplier accept", "supplier decline", "chip accept", "chip buy", "chip decline"]) expect(answers[key] ?? 0).toBeGreaterThanOrEqual(2);
    expect((answers["licence accept"] ?? 0) + (answers["licence more"] ?? 0)).toBeGreaterThanOrEqual(2);
    expect(answers["licence decline"] ?? 0).toBeGreaterThanOrEqual(1);
  }, 60_000);
});
