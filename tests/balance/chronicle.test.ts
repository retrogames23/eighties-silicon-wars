// Jahresberichte und Rückblick: Alles, was dort steht, muss zu den gespielten Quartalen passen.

import { describe, it, expect } from "vitest";
import { recordQuarter, reviewGame, yearGoal, type Chronicle } from "@/lib/game/Chronicle";
import { playerValue, valueRanking } from "@/lib/game/CompanyValue";
import type { DifficultyId } from "@/lib/game/Difficulty";
import { GameMechanics } from "@/lib/game/GameMechanics";
import { invest } from "@/lib/game/Investors";
import { createNewGame } from "@/lib/game/NewGame";
import { analyzeSales } from "@/lib/game/SalesAnalysis";
import { newGame, SENSIBLE_BOTS, TECH_LEADER, withInvestor, withProjects, type Bot, type Game } from "./bots";

interface Played { game: Game; turns: any[]; states: Game[]; end: any }

/** Wie im Spiel stehen die Rivalen schon vor der ersten Runde fest. */
const withRivals = (g: Game, level: DifficultyId): Game => ({ ...g, competitors: createNewGame(level).competitors });

/** Spielt wie die Oberfläche: Runde, Auswertung, Aufzeichnung. */
async function play(bot: Bot, level: DifficultyId, seed: string, quarters = 40, start: Game = withRivals(newGame(level, seed), level)): Promise<Played> {
  let g = start, end: any;
  const turns: any[] = [], states: Game[] = [];
  for (let t = 0; t < quarters && !end; t++) {
    await bot.play(g, t);
    const r = await GameMechanics.processQuarterTurn(g);
    states.push(g); turns.push(r);
    const chronicle = recordQuarter(g, r, analyzeSales(g, r));
    if (r.gameEndCondition?.isGameEnded) end = r.gameEndCondition;
    g = { ...r.updatedGameState, competitors: r.updatedCompetitors, chronicle, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) };
  }
  return { game: g, turns, states, end };
}
const sum = (list: any[], f: (x: any) => number) => list.reduce((s, x) => s + f(x), 0);

describe("Jahresberichte", () => {
  it("stimmen über die ganze Partie mit den Quartalen überein", async () => {
    const { game, turns, states, end } = await play(withProjects(SENSIBLE_BOTS[2], 0.5), "normal", "chronik");
    const { reports, open } = game.chronicle as Chronicle;
    expect(reports.map(r => r.year)).toEqual([1983, 1984, 1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992]);
    expect(open).toBeNull();
    reports.forEach((r, i) => {
      const year = turns.slice(i * 4, i * 4 + 4).map(t => t.quarterResults);
      expect(r.quarters).toBe(4);
      expect(r.revenue).toBeCloseTo(sum(year, q => q.totalRevenue));
      expect(r.units).toBe(sum(year, q => q.totalUnitsSold));
      expect(r.profit).toBe(sum(turns.slice(i * 4, i * 4 + 4), t => t.updatedGameState.profitHistory.at(-1)));
      const after = turns[i * 4 + 3];
      const ranking = valueRanking(after.updatedGameState, after.updatedCompetitors);
      expect(r.rank).toBe(ranking.findIndex(c => c.id === "player") + 1);
      expect(r.value).toBe(playerValue(after.updatedGameState).total);
      // Die Gründe erklären den Unterschied zum Vorjahresquartal vollständig.
      expect(r.unitsBefore + sum(r.changes, c => c.units)).toBe(r.unitsAfter);
      expect(r.unitsAfter).toBe(year[3].totalUnitsSold);
      if (i > 0) expect(r.unitsBefore).toBe(reports[i - 1].unitsAfter);
    });
    expect(reports.at(-1)!.rank).toBe(end.finalResults.playerRank);
    expect(reports.at(-1)!.value).toBe(end.finalResults.companyValue);
    // Jedes Gerät erscheint genau einmal, mit seinem Quartal.
    const devices = reports.flatMap(r => r.events.filter(e => e.kind === "device"));
    expect(devices.length).toBe(game.models.filter((m: any) => m.status !== "development").length);
    expect(states[0].chronicle).toBeUndefined();
  }, 20_000);

  it("das Jahresziel ist die Firma direkt davor, und erreicht heißt überholt", async () => {
    const { turns, game } = await play(TECH_LEADER, "easy", "ziel");
    const { reports, goal } = game.chronicle as Chronicle;
    reports.forEach((r, i) => {
      const at = turns[i * 4 + 3];
      const ranking = valueRanking(at.updatedGameState, at.updatedCompetitors).map(c => c.id);
      const own = ranking.indexOf("player");
      expect(r.goal!.met).toBe(r.goal!.defend ? own === 0 : own < ranking.indexOf(r.goal!.rival));
      const next = reports[i + 1]?.goal;
      if (next) expect([next.rival, next.defend]).toEqual(own === 0 ? [ranking[1], true] : [ranking[own - 1], false]);
    });
    expect(reports.some(r => r.goal!.met)).toBe(true);
    expect(goal).toBeNull();
  }, 20_000);

  it("vor der ersten Runde gibt es schon ein Ziel",  () => {
    const g = withRivals(newGame("normal"), "normal");
    expect(yearGoal(g)).toEqual({ year: 1983, rival: valueRanking(g, g.competitors).at(-2)!.id, defend: false });
  });

  it("schreibt nur mit: Die Partie verläuft mit und ohne Aufzeichnung gleich", async () => {
    const { game } = await play(TECH_LEADER, "hard", "gleich", 10);
    let g = newGame("hard", "gleich");
    for (let t = 0; t < 10; t++) {
      await TECH_LEADER.play(g, t);
      const r = await GameMechanics.processQuarterTurn(g);
      g = { ...r.updatedGameState, competitors: r.updatedCompetitors, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) };
    }
    expect(game.company).toEqual(g.company);
    expect(game.competitors).toEqual(g.competitors);
  });

  it("ein alter Spielstand beginnt mitten im Jahr und behauptet nichts über die Zeit davor", async () => {
    const early = (await play(TECH_LEADER, "normal", "alt", 14)).game;
    const { chronicle: _, marketSnapshot: __, ...old } = early;
    const { game } = await play(TECH_LEADER, "normal", "alt", 6, old);
    const { since, reports } = game.chronicle as Chronicle;
    expect(since).toEqual({ year: 1986, quarter: 3 });
    expect(reports[0].quarters).toBe(2);
    expect(reports[0].unitsBefore + sum(reports[0].changes, c => c.units)).toBe(reports[0].unitsAfter);
    expect(reviewGame(game).since).toEqual(since);
  });
});

describe("Rückblick", () => {
  it("der Vergleich mit der anderen Firma geht genau auf", async () => {
    for (const [level, seed] of [["easy", "a"], ["hard", "b"]] as const) {
      const { game, end } = await play(withInvestor("veronica"), level, seed);
      const { rival } = reviewGame(game);
      const others = end.finalResults.ranking.filter((c: any) => c.id !== "player");
      expect(rival!.id).toBe(others[0].id);
      expect(Math.abs(sum(rival!.parts, p => p.own) - end.finalResults.companyValue)).toBeLessThanOrEqual(1);
      expect(Math.abs(sum(rival!.parts, p => p.other) - others[0].value)).toBeLessThanOrEqual(1);
    }
  }, 30_000);

  it("Ausverkauf, Zinsen, Lager und Projekte summieren die Quartale", async () => {
    const { game, turns } = await play(withProjects(SENSIBLE_BOTS[2], 0.5), "normal", "summen");
    const t = (game.chronicle as Chronicle).totals, q = turns.map(x => x.quarterResults);
    expect(t.storage).toBe(sum(q, x => x.expenses.storage));
    expect(t.projectCost).toBe(sum(q, x => x.expenses.megaProjects));
    expect(t.missedUnits).toBe(sum(q, x => sum(x.modelResults, (m: any) => m.missed)));
    expect(t.projectCost).toBeGreaterThan(0);
    expect(t.projectGain).toBeGreaterThan(0);
    const items = reviewGame(game).items;
    expect(items.length).toBeGreaterThan(1);
    const sizes = items.map(i => Math.abs(i.amount));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  }, 20_000);

  it("ohne Projekte und Investoren wird ihnen nichts zugeschrieben", async () => {
    const { game } = await play(TECH_LEADER, "normal", "ohne", 12);
    const t = (game.chronicle as Chronicle).totals;
    expect([t.projectGain, t.projectCost, t.investorGain]).toEqual([0, 0, 0]);
    expect(reviewGame(game).items.map(i => i.kind)).not.toContain("investors");
  });

  it("Investoren: Beitrag und Preis stehen getrennt da", async () => {
    const start = invest(newGame("normal", "geld"), "charles", 20);
    const { game } = await play(TECH_LEADER, "normal", "geld", 40, start);
    const item = reviewGame(game).items.find(i => i.kind === "investors")!;
    const cash = game.vcRounds[0].cash_received;
    expect(item.got).toBe(Math.round(cash + (game.chronicle as Chronicle).totals.investorGain));
    expect(item.got!).toBeGreaterThan(cash);
    expect(item.amount).toBe(item.got! - item.paid!);
  }, 20_000);

  it("auch eine Pleite bekommt Jahresbericht und Rückblick", async () => {
    const broke: Bot = { name: "Pleite", play: g => { g.budget = { marketing: 400_000, development: 0, research: 0, support: 0 }; } };
    const { game, end } = await play(broke, "hard", "pleite");
    expect(end.outcome).toBe("bankrupt");
    const { reports } = game.chronicle as Chronicle;
    expect(reports.at(-1)!.goal!.met).toBe(false);
    expect(reviewGame(game).rival).not.toBeNull();
  });
});
