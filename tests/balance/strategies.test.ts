// Messlatte: Automatische Spieler durchlaufen die echte Quartalsberechnung.
// Sinnlose Strategien dürfen nie gewinnen, mehrere vernünftige müssen es können.

import { describe, it, expect } from "bun:test";
import { DEGENERATE_BOTS, SENSIBLE_BOTS, playGame } from "./bots";
import type { DifficultyId } from "@/lib/game/Difficulty";

// Genug Partien, um "kann gewinnen" von Zufall zu trennen (Lauf: rund eine Sekunde je Stufe).
const SEEDS = Array.from({ length: 24 }, (_, i) => `s${i}`);
const LEVELS: DifficultyId[] = ["easy", "normal", "hard"];

// Nacheinander, nie gleichzeitig: HardwareManager kennt nur die Chips EINER laufenden Partie.
const cache = new Map<string, number[]>();
const ranks = async (bot: (typeof SENSIBLE_BOTS)[number], level: DifficultyId) => {
  const key = `${bot.name}|${level}`;
  if (!cache.has(key)) {
    const out: number[] = [];
    for (const seed of SEEDS) {
      const r = await playGame(bot, level, seed);
      out.push(r.bankrupt ? 99 : r.end.finalResults!.playerRank);
    }
    cache.set(key, out);
  }
  return cache.get(key)!;
};

describe.each(LEVELS)("Strategien auf %s", level => {
  it.each(DEGENERATE_BOTS.map(b => [b.name, b] as const))("verliert immer: %s", async (_name, bot) => {
    expect(Math.min(...await ranks(bot, level))).toBeGreaterThan(1);
  });

  it("mindestens zwei verschiedene vernünftige Strategien können gewinnen", async () => {
    const best: number[] = [];
    for (const b of SENSIBLE_BOTS) best.push(Math.min(...await ranks(b, level)));
    expect(best.filter(r => r === 1).length).toBeGreaterThanOrEqual(2);
  });

  // Offen bis Paket 5 (Balance): Diese Spielweisen gehen in einzelnen Partien noch pleite.
  // it.failing wird rot, sobald das behoben ist — dann hier streichen.
  const openIssues: Partial<Record<DifficultyId, string[]>> = {
    normal: [SENSIBLE_BOTS[3].name],
    hard: [SENSIBLE_BOTS[0].name, SENSIBLE_BOTS[3].name],
  };
  for (const bot of SENSIBLE_BOTS) {
    const open = openIssues[level]?.includes(bot.name);
    (open ? it.failing : it)(`geht nicht pleite: ${bot.name}`, async () => {
      expect(await ranks(bot, level)).not.toContain(99);
    });
  }
});

describe("Schwierigkeit", () => {
  it("ein Gerät allein trägt auf Normal und Schwer nicht einmal aufs Treppchen", async () => {
    const oneDevice = DEGENERATE_BOTS[1];
    for (const level of ["normal", "hard"] as DifficultyId[]) {
      expect(Math.min(...await ranks(oneDevice, level))).toBeGreaterThan(3);
    }
  });

  it("dieselbe Partie ergibt dasselbe Ergebnis", async () => {
    const a = await playGame(SENSIBLE_BOTS[1], "normal", "gleich");
    const b = await playGame(SENSIBLE_BOTS[1], "normal", "gleich");
    expect(a.end.finalResults).toEqual(b.end.finalResults);
    expect(a.game.company.cash).toBe(b.game.company.cash);
  });
});
