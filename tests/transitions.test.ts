// Übergänge zwischen Runden, beim Laden und in die Zeitung.
import { describe, expect, test } from "bun:test";
import { GameMechanics } from "@/lib/game";
import { advanceGame, resumeGame } from "@/lib/game/AdvanceGame";
import { SAVE_SCUM_REPUTATION_PENALTY, SAVE_SCUM_THRESHOLD } from "@/lib/game/AntiExploit";
import { createNewGame, type GameState } from "@/lib/game/NewGame";
import type { PressArticle } from "@/lib/game/Playthrough";
import { mergePress } from "@/services/QuarterNews";

const article = (id: string, category: string, quarter = 1): PressArticle =>
  ({ id, category, game_year: 1983, game_quarter: quarter, headline: id, body: id });

describe("nächstes Quartal", () => {
  const step = async (game: GameState) =>
    advanceGame(game, await GameMechanics.processQuarterTurn(game), { events: [], press: [article("neu", "tech")] });

  test("zählt Quartal und Jahr weiter und behält die Partie", async () => {
    const game = { ...createNewGame("normal", { name: "Eins", logo: "cpu" }), seedSalt: "test" };
    const next = await step(game);
    expect([next.year, next.quarter]).toEqual([1983, 2]);
    expect(next.company.name).toBe("Eins");
    expect(next.pressArticles.map(a => a.id)).toContain("neu");
    const newYear = await step({ ...game, quarter: 4 });
    expect([newYear.year, newYear.quarter]).toEqual([1984, 1]);
  });
});

describe("Laden", () => {
  test("kostet erst nach wiederholtem Laden desselben Quartals Ruf", () => {
    let state = createNewGame();
    for (let i = 1; i < SAVE_SCUM_THRESHOLD; i++) {
      const loaded = resumeGame(state);
      expect(loaded.penaltyApplied).toBe(false);
      state = loaded.state;
    }
    let last = resumeGame(state);
    for (let i = 0; i < 3 && !last.penaltyApplied; i++) last = resumeGame(last.state);
    expect(last.penaltyApplied).toBe(true);
    expect(last.state.company.reputation).toBe(50 - SAVE_SCUM_REPUTATION_PENALTY);
  });

  test("ergänzt alte Spielstände", () => {
    const old = { ...createNewGame(), seedSalt: undefined, models: [{ id: "a", name: "Alt", cpu: "Z80" }] } as unknown as GameState;
    const { state } = resumeGame(old);
    expect(state.seedSalt).toBeTruthy();
    expect(state.models[0]).toMatchObject({ name: "Alt", revision: 1 });
  });
});

test("Zeitung: Ereignisse vorn, Rivalen hinten, andere Quartale gar nicht", () => {
  const own = { id: "spiel", year: 1983, quarter: 1, category: "world" as const, headline: "", content: "" };
  const merged = mergePress([own], [article("r", "competitor"), article("t", "tech"), article("x", "unbekannt"), article("alt", "tech", 2)], 1983, 1);
  expect(merged.map(n => n.id)).toEqual(["ai-t", "ai-x", "spiel", "ai-r"]);
  expect(merged[1].category).toBe("world");
});
