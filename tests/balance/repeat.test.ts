// Gleicher Stand, gleiches Ergebnis: das ganze Quartal, nicht nur der Zufallsgenerator.
// Und jeder Dollar und jedes Gerät hat eine Herkunft.

import { describe, expect, it } from "vitest";
import { NEWS_EVENTS, newsForQuarter } from "@/data/NewsEvents";
import { nextQuarter } from "@/lib/game/Difficulty";
import { forecastQuarter } from "@/lib/game/Forecast";
import { GameMechanics } from "@/lib/game/GameMechanics";
import { stockOf } from "@/lib/game/Production";
import { newGame, playGame, TECH_LEADER, withInvestors, withProjects, YES_TO_ALL, type Bot, type Game } from "./bots";

const turn = (g: Game) => GameMechanics.processQuarterTurn(structuredClone(g));

/** Spielt eine Partie und sieht sich jeden Stand an, bevor die Runde läuft. */
const watch = (bot: Bot, look: (g: Game) => Promise<void>) =>
  playGame({ name: bot.name, play: async (g, n) => { await bot.play(g, n); await look(g); } }, "normal", "gleich");

describe("Das Quartal", () => {
  for (const bot of [YES_TO_ALL, withProjects(withInvestors(TECH_LEADER, ["veronica", "charles", "hiroshi"]), 0.5)]) {
    it(`ergibt zweimal dasselbe, auch nach einer Prognose; Kasse und Geräte gehen auf (${bot.name})`, async () => {
      let quarters = 0;
      await watch(bot, async g => {
        const before = structuredClone(g);
        const first = await turn(g);
        await forecastQuarter(g);
        expect(g).toEqual(before);
        expect(await turn(g)).toEqual(first);

        const q = first.quarterResults;
        if (!q) return;
        quarters++;
        const spent = Object.values(q.expenses as Record<string, number>).reduce((s, n) => s + n, 0);
        expect(Math.abs(q.totalRevenue + q.licenseIncome + q.chipFee - spent - q.netCashFlow)).toBeLessThan(3);
        const rescue = q.emergencyLoanGranted ? first.updatedGameState.loans.at(-1).principal : 0;
        expect(Math.abs(first.updatedGameState.company.cash - g.company.cash - q.netCashFlow - rescue)).toBeLessThan(3);
        for (const m of q.modelResults) {
          const left = stockOf(first.updatedGameState.models.find((x: { id: string }) => x.id === m.modelId));
          const order = q.bigOrder?.device === m.modelName ? q.bigOrder.delivered : 0;
          const gone = m.stockBefore + m.produced - left;
          expect(Math.min(Math.abs(gone - m.unitsSold), Math.abs(gone - m.unitsSold - order))).toBeLessThan(1);
        }
      });
      expect(quarters).toBeGreaterThan(10);
    }, 60_000);
  }

  it("ergibt auch mit Notkredit zweimal dasselbe", async () => {
    const g = newGame("normal", "notkredit");
    g.company.cash = -2_000_000;
    const first = await turn(g);
    expect(first.quarterResults.emergencyLoanGranted).toBe(true);
    await new Promise(done => setTimeout(done, 5));
    expect(await turn(g)).toEqual(first);
  });
});

describe("Die Zeitung", () => {
  it("bringt jedes historische Ereignis in seinem Quartal, auch wenn der Schreibtisch vorher gerechnet hat", async () => {
    for (const e of NEWS_EVENTS) {
      const g = { ...newGame("easy", "zeitung"), year: e.year, quarter: e.quarter } as Game;
      await forecastQuarter(g);
      expect((await turn(g)).newsEvents.map((n: { id: string }) => n.id)).toContain(e.id);
    }
  }, 20_000);

  it("wiederholt ohne Ereignis keine Meldung, ehe alle dran waren", () => {
    const keys: string[] = [];
    for (let at = { year: 1988, quarter: 3 }; at.year < 1993; at = nextQuarter(at.year, at.quarter)) keys.push(newsForQuarter(at.year, at.quarter, "a")[0].headline);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
