// Messlatte: Automatische Spieler durchlaufen die echte Quartalsberechnung.
// Je Stufe eine Testdatei (strategies.<stufe>.test.ts), damit sie parallel laufen können.
// Sinnlose Strategien dürfen nie gewinnen, mehrere vernünftige müssen es können.

import { describe, it, expect } from "bun:test";
import { DEGENERATE_BOTS, SENSIBLE_BOTS, TECH_LEADER, playGame, type Bot } from "./bots";
import { DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";

// 24 Partien, um "kann gewinnen" von Zufall zu trennen; in Portionen wegen der Zeitgrenze je Test.
const PORTIONS = [0, 8, 16].map(from => Array.from({ length: 8 }, (_, i) => `s${from + i}`));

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
      it(`gewinnt nie: ${bot.name} (${portion + 1}/3)`, async () => {
        expect(Math.min(...(await outcomes(bot, level, seeds)).map(o => o.rank))).toBeGreaterThan(1);
      });
    }
    for (const bot of SENSIBLE_BOTS) {
      it(`geht nicht pleite: ${bot.name} (${portion + 1}/3)`, async () => {
        expect((await outcomes(bot, level, seeds)).filter(o => o.bankrupt)).toEqual([]);
      });
    }
  });

  // Ab hier sind alle Partien schon gespielt.
  const all = PORTIONS.flat();

  it("mindestens drei verschiedene vernünftige Strategien können gewinnen, darunter die teuerste", async () => {
    const winners: string[] = [];
    for (const b of SENSIBLE_BOTS) if ((await outcomes(b, level, all)).some(o => o.rank === 1)) winners.push(b.name);
    expect(winners.length).toBeGreaterThanOrEqual(3);
    expect(winners).toContain(TECH_LEADER.name);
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
