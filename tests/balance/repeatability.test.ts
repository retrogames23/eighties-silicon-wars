import { describe, it, expect } from "bun:test";
import { SENSIBLE_BOTS, playGame } from "./bots";

describe("Wiederholbarkeit", () => {
  it("dieselbe Partie ergibt dasselbe Ergebnis", async () => {
    const a = await playGame(SENSIBLE_BOTS[1], "normal", "gleich");
    const b = await playGame(SENSIBLE_BOTS[1], "normal", "gleich");
    expect(a.end.finalResults).toEqual(b.end.finalResults);
    expect(a.game.company.cash).toBe(b.game.company.cash);
  });
});
