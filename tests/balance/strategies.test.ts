// Messlatte: Automatische Spieler durchlaufen die echte Quartalsberechnung.
// Sinnlose Strategien dürfen nie gewinnen, mehrere vernünftige müssen es können.

import { describe, it, expect } from "vitest";
import { DEGENERATE_BOTS, SENSIBLE_BOTS, playGame } from "./bots";
import type { DifficultyId } from "@/lib/game/Difficulty";

// Genug Partien, um "kann gewinnen" von Zufall zu trennen (Lauf: rund eine Sekunde je Stufe).
const SEEDS = Array.from({ length: 24 }, (_, i) => `s${i}`);
const LEVELS: DifficultyId[] = ["easy", "normal", "hard"];

const ranks = async (bot: (typeof SENSIBLE_BOTS)[number], level: DifficultyId) =>
  Promise.all(SEEDS.map(async seed => {
    const r = await playGame(bot, level, seed);
    return r.bankrupt ? 99 : r.end.finalResults!.playerRank;
  }));

describe.each(LEVELS)("Strategien auf %s", level => {
  it.each(DEGENERATE_BOTS.map(b => [b.name, b] as const))("verliert immer: %s", async (_name, bot) => {
    expect(Math.min(...await ranks(bot, level))).toBeGreaterThan(1);
  });

  it("mindestens zwei verschiedene vernünftige Strategien können gewinnen", async () => {
    const best = await Promise.all(SENSIBLE_BOTS.map(async b => Math.min(...await ranks(b, level))));
    expect(best.filter(r => r === 1).length).toBeGreaterThanOrEqual(2);
  });

  it("vernünftiges Spielen führt nicht in die Pleite", async () => {
    for (const bot of SENSIBLE_BOTS) expect(await ranks(bot, level)).not.toContain(99);
  });
});

describe("Schwierigkeit", () => {
  it("ein Gerät allein trägt auf Normal und Schwer nicht einmal aufs Treppchen", async () => {
    const oneDevice = DEGENERATE_BOTS[1];
    for (const level of ["normal", "hard"] as DifficultyId[]) {
      expect(Math.min(...await ranks(oneDevice, level))).toBeGreaterThan(3);
    }
  });

  it("dieselbe Partie ergibt dasselbe Ergebnis", async () => {
    const [a, b] = await Promise.all([1, 2].map(() => playGame(SENSIBLE_BOTS[1], "normal", "gleich")));
    expect(a.end.finalResults).toEqual(b.end.finalResults);
    expect(a.game.company.cash).toBe(b.game.company.cash);
  });
});
