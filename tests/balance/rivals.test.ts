// Rivalen mit eigener Kasse: Abrechnung, Entscheidungen, Pleiten, alte Spielstände.

import { describe, it, expect } from "vitest";
import { GameMechanics, type Competitor } from "@/lib/game";
import { characterOf, RIVALS, rivalsOf, seedRivals, toMarketFirms } from "@/lib/game/CompetitorAI";
import { DIFFICULTY_PROFILES, quarterIndex, type DifficultyId } from "@/lib/game/Difficulty";
import { previewSales, resolveMarket } from "@/lib/game/Market";
import { stockValue } from "@/lib/game/Production";
import { article, describeMove, newsworthyMoves } from "@/lib/game/RivalNews";
import de from "../../public/locales/de/ui.json";
import en from "../../public/locales/en/ui.json";
import { newGame, playGame, SENSIBLE_BOTS } from "./bots";

const LEVELS: DifficultyId[] = ["easy", "normal", "hard"];
const turn = (g: any) => GameMechanics.processQuarterTurn(g);
const game = (level: DifficultyId, over: object = {}) => ({ ...newGame(level, "rivalen"), ...over });

/** Eine Partie; `seen` erhält die Rivalen vor jedem Quartal. */
async function watch(level: DifficultyId, bot = SENSIBLE_BOTS[1], seed = "beobachtet") {
  const seen: Competitor[][] = [];
  const result = await playGame({ name: bot.name, play: (g, t) => { if (g.competitors) seen.push(g.competitors); bot.play(g, t); } }, level, seed);
  seen.push(result.game.competitors);
  return { seen, result };
}

describe("Rivalen", () => {
  it("starten zu siebt mit Kasse und verkäuflichen Geräten aus echten Bauteilen", () => {
    for (const level of LEVELS) for (let y = 1983; y <= 1992; y++) {
      const firms = seedRivals(DIFFICULTY_PROFILES[level], y, 4);
      expect(firms.length).toBe(7);
      for (const f of firms) {
        expect(f.cash).toBeGreaterThan(0);
        expect(f.models.length).toBeGreaterThan(0);
        for (const m of f.models) expect(m.price > 0 && !!m.spec!.cpu && [1, 2, 3, 4].includes(m.releaseQuarter)).toBe(true);
      }
    }
  });

  it("jeder Dollar ist nachvollziehbar: Kasse = Kasse davor + Umsatz − alle Ausgaben, Gewinn zählt das Lager mit", async () => {
    for (const level of LEVELS) {
      const { seen } = await watch(level);
      for (let i = 1; i < seen.length; i++) for (const f of seen[i]) {
        const before = seen[i - 1].find(x => x.id === f.id)!;
        if (before.status === "bankrupt") continue;
        const b = f.books!;
        expect(Math.abs(b.profit - (b.revenue + b.clearance + (b.deals ?? 0) + b.stockChange - b.production - b.storage - b.capacity - b.marketing - b.overhead - (b.projects ?? 0) - b.development))).toBeLessThanOrEqual(4);
        expect(Math.abs(f.cash! - before.cash! - b.profit + b.stockChange)).toBeLessThanOrEqual(4);
        expect(b.stockChange).toBe(stockValue(f.models) - stockValue(before.models));
        expect(b.marketing).toBe(before.marketingBudget);
      }
    }
  }, 20_000);

  it("bringen im Lauf der Partie neue Geräte heraus und haben immer etwas im Angebot", async () => {
    const { seen } = await watch("normal");
    for (const c of RIVALS) {
      const names = new Set(seen.flatMap(s => s.find(f => f.id === c.id)!.models.map(m => m.name)));
      expect(names.size).toBeGreaterThan(4);
    }
    expect(new Set(seen.flatMap(s => s.map(f => f.models.length))).has(0)).toBe(false);
  });

  it("nennen zu jeder Entscheidung einen Grund, der in beiden Sprachen ausformuliert ist", async () => {
    const { seen } = await watch("hard");
    const moves = seen.flatMap(s => s.flatMap(f => f.moves ?? []));
    expect(new Set(moves.map(m => m.kind)).size).toBeGreaterThanOrEqual(4);
    for (const texts of [de, en] as any[]) {
      const t = ((key: string) => key.replace("ui:", "").split(".").reduce((o: any, k) => o?.[k], texts)) as any;
      for (const m of [...moves, { kind: "bankrupt", reason: "out_of_money", year: 1990, quarter: 1 } as const]) {
        const { what, why } = describeMove(m, t, "de");
        expect(typeof what).toBe("string");
        expect(typeof why).toBe("string");
      }
      for (const c of RIVALS) expect(texts.competitors.characters[c.id]).toBeTruthy();
    }
  });

  it("die Vorschau eines Rivalen rechnet wie der echte Markt", () => {
    const rivals = seedRivals(DIFFICULTY_PROFILES.normal, 1987, 2);
    const firms = toMarketFirms(rivals, DIFFICULTY_PROFILES.normal, 1987, 2);
    const own = firms[2];
    const preview = previewSales({ year: 1987, quarter: 2, firms }, own.id)(own.devices);
    // Der Zufall schwankt um höchstens 10 % — im Mittel vieler Quartale bleibt die Vorschau übrig.
    const runs = Array.from({ length: 300 }, (_, seed) =>
      resolveMarket({ year: 1987, quarter: 2, firms, seed, demand: { gamer: 1, business: 1, workstation: 1 } }).units[own.id]);
    for (const d of own.devices) {
      const mean = runs.reduce((s, u) => s + u[d.id].gamer + u[d.id].business + u[d.id].workstation, 0) / runs.length;
      expect(Math.abs(mean - preview[d.id])).toBeLessThan(preview[d.id] * 0.03 + 3);
    }
  });

  it("verlieren sie Kunden an den Spieler, reagieren sie und benennen ihn", async () => {
    // Der Massenmarkt greift sie mit kleinen Preisen an; nicht jede Partie bringt denselben Streit.
    let answers = 0;
    for (const seed of ["beobachtet", "s1", "s2", "s3"]) {
      const { seen } = await watch("hard", SENSIBLE_BOTS[0], seed);
      answers += seen.flatMap(s => s.flatMap(f => f.moves ?? [])).filter(m => m.reason === "lost_customers" && m.other === "player").length;
    }
    expect(answers).toBeGreaterThan(3);
  }, 20_000);

  it("entscheiden anders, wenn der Spieler anders spielt", async () => {
    const plan = (r: { seen: Competitor[][] }) => r.seen.map(s => s.map(f => f.models.map(m => [m.name, m.price])));
    expect(plan(await watch("hard", SENSIBLE_BOTS[1]))).not.toEqual(plan(await watch("hard", SENSIBLE_BOTS[2])));
    expect(plan(await watch("hard", SENSIBLE_BOTS[1]))).toEqual(plan(await watch("hard", SENSIBLE_BOTS[1])));
  });

  it("senken im Preiskrieg wirklich die Preise und kehren danach zum Listenpreis zurück", async () => {
    const now = quarterIndex(1987, 1);
    const g = game("normal", { year: 1987, quarter: 1 });
    const ibm = (r: any) => r.updatedCompetitors.find((c: Competitor) => c.id === "ibm") as Competitor;
    const war = await turn({ ...g, priceWars: [{ segment: "business", firmId: "ibm", startIdx: now + 1, endIdx: now + 1 }] });
    for (const m of ibm(war).models) expect(m.price).toBe(Math.round(m.listPrice! * 0.75));
    const after = await turn({ ...war.updatedGameState, quarter: 2, competitors: war.updatedCompetitors });
    for (const m of ibm(after).models) expect(m.price).toBe(m.listPrice!);
  });
});

describe("Pleite", () => {
  const broke = (cash: number) => {
    const g = game("normal", { year: 1986, quarter: 1 });
    g.competitors = seedRivals(DIFFICULTY_PROFILES.normal, 1986, 1).map(f => f.id === "garage" ? { ...f, cash } : f);
    return g;
  };

  it("eine Firma ohne Geld und Kredit verschwindet, ihre Kunden kaufen woanders oder gar nicht", async () => {
    const g = broke(-5_000_000);
    const first = await turn(g);
    const gone = first.updatedCompetitors.find(c => c.id === "garage")!;
    expect(gone.status).toBe("bankrupt");
    expect(gone.models).toEqual([]);
    expect(gone.moves![0].kind).toBe("bankrupt");

    const next = { ...first.updatedGameState, quarter: 2, competitors: first.updatedCompetitors };
    const second = await turn(next);
    const still = second.updatedCompetitors.find(c => c.id === "garage")!;
    expect(still.status).toBe("bankrupt");
    expect(still.moves).toEqual([]);
    expect(still.marketShare).toBe(0);
    expect(still.cash).toBe(gone.cash);
    expect(second.updatedGameState.rivalUnitHistory.garage.at(-1)).toBe(0);
  });

  it("leichte Schulden allein bringen niemanden um", async () => {
    const r = await turn(broke(-20_000));
    expect(r.updatedCompetitors.find(c => c.id === "garage")!.status).toBe("active");
  });

  it("wer Verluste macht, spart", async () => {
    const g = broke(3_000_000);
    g.competitors = g.competitors.map((f: Competitor) => f.id === "garage"
      ? { ...f, lossQuarters: 2, models: f.models.map(m => ({ ...m, price: 50_000, listPrice: 50_000 })) } : f);
    const garage = (await turn(g)).updatedCompetitors.find(c => c.id === "garage")!;
    expect(garage.moves!.map(m => m.kind)).toContain("layoffs");
    expect(garage.overheadFactor).toBeLessThan(1);
  });
});

describe("Spielstände und Zeitung", () => {
  it("alte Spielstände ohne Kasse steigen mit einem passenden Zustand ein, neue bleiben unberührt", () => {
    const profile = DIFFICULTY_PROFILES.normal;
    const old = [{ id: "ibm", name: "IBM", marketShare: 40, reputation: 80, models: [], marketingBudget: 0, developmentBudget: 0 }];
    const entered = rivalsOf(old, profile, 1988, 3);
    expect(entered.map(f => f.id)).toEqual(RIVALS.map(r => r.id));
    expect(entered[0].cash!).toBeGreaterThan(characterOf("apple")!.startCash);
    expect(entered[0].models[0].releaseYear).toBeGreaterThanOrEqual(1987);
    expect(rivalsOf(entered, profile, 1988, 4)).toBe(entered);
  });

  it("der Spielstand übersteht Speichern und Laden", async () => {
    const r = await turn(game("hard"));
    const next = { ...r.updatedGameState, quarter: 2, competitors: r.updatedCompetitors };
    const a = await turn(next);
    const b = await turn(JSON.parse(JSON.stringify(next)));
    expect(JSON.stringify(b.updatedCompetitors)).toBe(JSON.stringify(a.updatedCompetitors));
  });

  it("die Zeitung bringt höchstens eine Meldung je Firma, Pleiten zuerst", () => {
    const move = (kind: any) => ({ kind, reason: "losses" as const, year: 1985, quarter: 1 });
    const f = (id: string, ...kinds: string[]) => ({ id, name: id, marketShare: 1, moves: kinds.map(move) }) as unknown as Competitor;
    const news = newsworthyMoves([f("a", "price_hike", "layoffs"), f("b", "new_model"), f("c", "bankrupt"), f("d")]);
    expect(news.map(n => [n.firm.id, n.move.kind])).toEqual([["c", "bankrupt"], ["b", "new_model"], ["a", "layoffs"]]);
    expect(article(news[0].move, "x", "y")).toMatchObject({ game_year: 1985, game_quarter: 1, category: "competitor" });
  });
});
