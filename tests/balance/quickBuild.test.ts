import { describe, expect, it } from "bun:test";
import { affordableRun, FIRST_RUN, quickBuild, type PresetKind } from "@/lib/game/QuickBuild";
import { DIFFICULTY_PROFILES } from "@/lib/game/Difficulty";
import { HardwareManager } from "@/utils/HardwareManager";
import { getComputerCases } from "@/data/computerCases";
import { playGame, quickBuilder } from "./bots";

const build = (kind: PresetKind, cash: number, year: number, quarter: number) =>
  quickBuild(kind, HardwareManager.getAvailableComponents(year, quarter, []), getComputerCases(((k: string) => k) as never, year, quarter), { cash, year, quarter });
const cost = (b: ReturnType<typeof build>) => b.parts.reduce((s, c) => s + c.cost, 0);
const quarters = Array.from({ length: 40 }, (_, i) => [1983 + Math.floor(i / 4), i % 4 + 1] as const);

describe("Schnellbau", () => {
  it("lässt im ersten Jahr auf jeder Stufe Geld für die erste Serie", () => {
    for (const { startingCash } of Object.values(DIFFICULTY_PROFILES)) for (const [year, quarter] of quarters.slice(0, 4)) {
      for (const kind of ["budget", "balanced", "highend"] as const) {
        const b = build(kind, startingCash, year, quarter);
        expect(b.parts).toHaveLength(5);
        expect(affordableRun(b.parts, b.case!.price, { cash: startingCash, year, quarter })).toBeGreaterThanOrEqual(FIRST_RUN);
      }
    }
    expect(build("highend", DIFFICULTY_PROFILES.normal.startingCash, 1983, 1).limited).toBe(true);
  });

  it("nimmt mit voller Kasse die besten Teile; Ausgewogen kostet höchstens die Hälfte, Budget ein Viertel", () => {
    for (const [year, quarter] of quarters) {
      const top = build("highend", 1e9, year, quarter), middle = build("balanced", 1e9, year, quarter), cheap = build("budget", 1e9, year, quarter);
      expect([top.limited, middle.limited, cheap.limited]).toEqual([false, false, false]);
      for (const part of top.parts) {
        const rivals = HardwareManager.getAvailableComponents(year, quarter, []).filter(c => c.type === part.type && c.available);
        expect(part.performance).toBe(Math.max(...rivals.map(c => c.performance)));
      }
      expect(cost(middle)).toBeLessThanOrEqual(cost(top) / 2);
      expect(cost(cheap)).toBeLessThanOrEqual(cost(top) / 4);
      expect(cost(middle)).toBeGreaterThan(cost(cheap));
    }
  });

  it("gibt auch ohne Geld ein vollständiges Gerät und endet", () => {
    const b = build("highend", 0, 1990, 1);
    expect(b.parts).toHaveLength(5);
    expect(b.run).toBe(0);
  });

  for (const level of ["easy", "normal", "hard"] as const) for (const kind of ["budget", "balanced", "highend"] as const) {
    it(`wer immer damit baut, geht nicht pleite (${level}, ${kind})`, async () => {
      for (let i = 0; i < 4; i++) expect((await playGame(quickBuilder(kind), level, `schnell-${i}`)).bankrupt).toBe(false);
    }, 60_000);
  }
});
