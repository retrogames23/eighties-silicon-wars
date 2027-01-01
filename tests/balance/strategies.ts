// Messlatte: Automatische Spieler durchlaufen die echte Quartalsberechnung.
// Je Stufe eine Testdatei (strategies.<stufe>.test.ts), damit sie parallel laufen können.
// Sinnlose Strategien dürfen nie gewinnen, mehrere vernünftige müssen es können.

import { describe, it, expect } from "bun:test";
import { DEGENERATE_BOTS, OFFICE, PATTERN, SENSIBLE_BOTS, TECH_LEADER, YES_TO_ALL, playGame, withInvestors, withProjects, type Bot } from "./bots";
import { DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";

// 24 Partien, um "kann gewinnen" von Zufall zu trennen; in Portionen wegen der Zeitgrenze je Test.
const PORTIONS = [0, 4, 8, 12, 16, 20].map(from => Array.from({ length: 4 }, (_, i) => `s${from + i}`));

/** Siegquote der besten Strategie: Die Stufen dürfen sich nicht überlappen. */
const BEST_WIN_RATE: Record<DifficultyId, [min: number, max: number]> = { easy: [0.85, 1], normal: [0.6, 0.8], hard: [0.3, 0.55] };
/** So oft muss eine Strategie gewinnen, um als Weg zum Sieg zu zählen. */
const VIABLE = 0.2;

/** Die beiden stärksten Firmen mit allem, was das Langzeitspiel bietet. */
const FULL_BOTS: Bot[] = [TECH_LEADER, OFFICE].flatMap(bot => [
  withProjects(bot, 0.5),
  withProjects(withInvestors(bot, ["veronica"]), 0.5),
  withProjects(withInvestors(bot, ["veronica", "charles", "hiroshi"]), 0.5),
]);

interface Outcome { rank: number; bankrupt: boolean; lowestFirstYearCash: number }

// Nacheinander, nie gleichzeitig: HardwareManager kennt nur die Chips EINER laufenden Partie.
const cache = new Map<string, Outcome>();
async function outcomes(bot: Bot, level: DifficultyId, seeds: string[]): Promise<Outcome[]> {
  const out: Outcome[] = [];
  for (const seed of seeds) {
    const key = `${bot.name}|${level}|${seed}`;
    if (!cache.has(key)) {
      const r = await playGame(bot, level, seed);
      cache.set(key, {
        rank: r.bankrupt ? 99 : r.end.finalResults!.playerRank,
        bankrupt: r.bankrupt,
        lowestFirstYearCash: r.lowestFirstYearCash,
      });
    }
    out.push(cache.get(key)!);
  }
  return out;
}

export const describeStrategies = (level: DifficultyId) => describe(`Strategien auf ${level}`, () => {
  PORTIONS.forEach((seeds, portion) => {
    for (const bot of DEGENERATE_BOTS) {
      it(`gewinnt nie: ${bot.name} (${portion + 1}/${PORTIONS.length})`, async () => {
        expect(Math.min(...(await outcomes(bot, level, seeds)).map(o => o.rank))).toBeGreaterThan(1);
      });
    }
    for (const bot of SENSIBLE_BOTS) {
      it(`geht nicht pleite: ${bot.name} (${portion + 1}/${PORTIONS.length})`, async () => {
        expect((await outcomes(bot, level, seeds)).filter(o => o.bankrupt)).toEqual([]);
      }, 30_000);
    }
  });

  for (const bot of FULL_BOTS) {
    it(`Projekte und Investoren sprengen die Stufe nicht: ${bot.name}`, async () => {
      const played = await outcomes(bot, level, PORTIONS.flat());
      const rate = played.filter(o => o.rank === 1).length / played.length;
      expect(played.filter(o => o.bankrupt)).toEqual([]);
      expect(rate).toBeLessThanOrEqual(BEST_WIN_RATE[level][1]);
      // Auch mit fremdem Geld bleibt es ein Weg zum Sieg.
      expect(rate).toBeGreaterThanOrEqual(VIABLE);
    }, 90_000);
  }

  // Wer immer dasselbe tut, soll durchkommen, aber selten gewinnen; blind zusagen ist schlechter als abwägen.
  it("jede Anfrage abzuwägen schlägt das feste Muster und das blinde Ja", async () => {
    const wins = async (bot: Bot) => (await outcomes(bot, level, PORTIONS.flat())).filter(o => o.rank === 1).length / 24;
    const [weighs, pattern, yes] = [await wins(TECH_LEADER), await wins(PATTERN), await wins(YES_TO_ALL)];
    if (level !== "easy") expect(pattern).toBeLessThanOrEqual(0.25);
    expect(pattern).toBeLessThanOrEqual(weighs);
    expect(yes).toBeLessThan(weighs);
    expect((await outcomes(PATTERN, level, PORTIONS.flat())).filter(o => o.bankrupt)).toEqual([]);
  }, 120_000);

  // Ab hier sind alle Partien schon gespielt.
  const all = PORTIONS.flat();

  it("mindestens drei verschiedene vernünftige Strategien gewinnen regelmäßig, darunter die teuerste und die Bürofirma, und keine zu oft oder zu selten", async () => {
    const rates = new Map<string, number>();
    for (const b of SENSIBLE_BOTS) rates.set(b.name, (await outcomes(b, level, all)).filter(o => o.rank === 1).length / all.length);
    const winners = [...rates].filter(([, rate]) => rate >= VIABLE).map(([name]) => name);
    expect(winners.length).toBeGreaterThanOrEqual(3);
    expect(winners).toContain(TECH_LEADER.name);
    expect(winners).toContain(OFFICE.name);
    const best = Math.max(...rates.values());
    expect(best).toBeGreaterThanOrEqual(BEST_WIN_RATE[level][0]);
    expect(best).toBeLessThanOrEqual(BEST_WIN_RATE[level][1]);
  });

  if (level !== "easy") {
    it("im ersten Jahr ist das Geld knapp: Jede Strategie muss an mehr als ein Drittel des Startkapitals", async () => {
      for (const b of SENSIBLE_BOTS) for (const o of await outcomes(b, level, all)) {
        expect(o.lowestFirstYearCash).toBeLessThan(DIFFICULTY_PROFILES[level].startingCash * 2 / 3);
      }
    });

    it("keine Strategie gewinnt sicher", async () => {
      for (const b of SENSIBLE_BOTS) expect((await outcomes(b, level, all)).some(o => o.rank > 1)).toBe(true);
    });

    it("ein Gerät allein trägt nicht einmal aufs Treppchen", async () => {
      expect(Math.min(...(await outcomes(DEGENERATE_BOTS[1], level, all)).map(o => o.rank))).toBeGreaterThan(3);
    });
  }
});
