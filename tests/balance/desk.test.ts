// Der Schreibtisch: Seine Vorschläge müssen verschwinden, sobald man sie annimmt, und eine Firma tragen.

import { describe, expect, it } from "vitest";
import { deskItems, priceGains, openDecisions, type DeskItem } from "@/lib/game/Desk";
import { forecastQuarter } from "@/lib/game/Forecast";
import type { DifficultyId } from "@/lib/game/Difficulty";
import { available, borrowForProduction, design, newGame, playGame, type Bot, type Game } from "./bots";

const items = async (g: Game): Promise<DeskItem[]> => {
  const f = await forecastQuarter(g);
  return deskItems(g, f, f ? await priceGains(g, f) : {});
};
/** Die besten Teile, die sich die Firma leisten kann; das erste Gerät bleibt ohne Festplatte. */
const invent = (g: Game, family: string | null) => (g.models.length > 0 ? [Infinity, 400, 200, 100] : [200, 100]).some(cap =>
  design(g, (["cpu", "gpu", "memory", "sound", "storage"] as const).map(t => available(g, t, cap)[0]), c => c * 2, family));

/** Nimmt jeden Vorschlag an und entwirft, wenn der Schreibtisch es verlangt. Sonst tut er nichts. */
const obedient = (watch?: (g: Game, seen: DeskItem[]) => void): Bot => ({
  name: "Folgt dem Schreibtisch",
  play: async g => {
    const seen: DeskItem[] = [];
    const tried = new Set<string>();
    for (let round = 0; round < 20; round++) {
      const next = (await items(g)).find(i => !tried.has(i.id) && (i.accept || i.target.kind === "workshop" || i.id === "cash"));
      if (!next) break;
      tried.add(next.id);
      seen.push(next);
      if (next.accept) {
        Object.assign(g, next.accept.change(g));
        // Ein angenommener Vorschlag ist erledigt.
        expect({ id: next.id, again: (await items(g)).some(i => i.id === next.id && !i.id.startsWith("hire")) }).toEqual({ id: next.id, again: false });
      } else if (next.target.kind === "workshop") invent(g, next.target.family ?? null);
      else borrowForProduction(g);
    }
    watch?.(g, seen);
  },
});

describe("Schreibtisch", () => {
  it("verlangt am Anfang ein Team und ein Gerät", async () => {
    const list = await items(newGame("normal"));
    expect(list.map(i => i.id)).toEqual(["hire:engineer", "hire:marketer", "design"]);
    expect(openDecisions(list)).toBe(3);
  });

  // Auf „schwer“ reicht Gehorsam nicht immer: Dort muss man selbst rechnen.
  for (const level of ["easy", "normal"] as DifficultyId[]) {
    it(`trägt eine Firma bis 1992 (${level})`, async () => {
      const counts: number[] = [];
      // Nacheinander: HardwareManager kennt nur die Chips EINER laufenden Partie.
      const runs = [];
      for (const n of [1, 2]) runs.push(await playGame(obedient((_, seen) => counts.push(seen.length)), level, `tisch-${n}`));
      expect(runs.map(r => r.bankrupt)).toEqual([false, false]);
      // Eine gewöhnliche Runde passt auf einen Bildschirm.
      expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeLessThan(5);
    }, 60_000);
  }
});
