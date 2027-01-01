// Das geführte erste Jahr: immer genau ein nächster Schritt, und jeder lässt sich erledigen.

import { describe, expect, it } from "vitest";
import { applicants, type Target } from "@/lib/game/Desk";
import { guideStep, withSeen } from "@/lib/game/Guide";
import { newGame, type Game } from "./bots";

const model = (status: string) => ({ id: "eins", name: "Eins", status, price: 300 });
const hire = (g: Game, role: string): Game => ({ ...g, staff: [...g.staff, applicants(g).find(c => c.role === role)!] });
const at = (g: Game, quarter: number, year = 1983): Game => ({ ...g, quarter, year });
const look = (g: Game, target: Target): Game => withSeen(g, target);

describe("Geführtes erstes Jahr", () => {
  it("beginnt mit Team, Gerät und Rundenwechsel", () => {
    let g = newGame("normal");
    expect(guideStep(g)).toMatchObject({ id: "engineer", done: 0, total: 4, target: { kind: "area", area: "development" } });
    g = hire(g, "engineer");
    expect(guideStep(g)).toMatchObject({ id: "marketer", done: 1 });
    g = { ...hire(g, "marketer"), models: [model("development")] };
    expect(guideStep(g)).toEqual({ id: "finish", quarter: 1, target: null, done: 3, total: 4 });
  });

  it("holt Versäumtes im nächsten Quartal nach", () => {
    const g = { ...hire(newGame("normal"), "engineer"), models: [model("released")] };
    expect(guideStep(at(g, 2))?.id).toBe("marketer");
  });

  it("hakt Angesehenes ab, gleich auf welchem Weg man hinkam", () => {
    let g = at({ ...hire(hire(newGame("normal"), "engineer"), "marketer"), models: [model("released")], budget: { marketing: 20_000, development: 0, research: 0, support: 0 } }, 2);
    expect(guideStep(g)).toMatchObject({ id: "price", target: { kind: "device", id: "eins" } });
    g = look(g, { kind: "device", id: "eins" });
    expect(guideStep(g)?.id).toBe("finish");
    // Zu Weihnachten ist dasselbe Blatt ein neuer Schritt.
    expect(guideStep(at(hire(g, "support"), 4))?.id).toBe("christmas");
    // Wer nur eine Fachkraft ansieht, hat sie noch nicht eingestellt.
    const fresh = newGame("normal");
    expect(look(fresh, { kind: "area", area: "development" })).toBe(fresh);
  });

  it("überspringt, was ohne Gerät im Handel keinen Sinn ergibt", () => {
    const g = at({ ...hire(hire(newGame("normal"), "engineer"), "marketer"), models: [model("development")], budget: { marketing: 20_000 } }, 2);
    expect(guideStep(g)).toMatchObject({ id: "finish", done: 1, total: 2 });
  });

  it("endet mit dem ersten Jahr und merkt sich danach nichts mehr", () => {
    const g = at({ ...newGame("normal"), models: [model("released")] }, 1, 1984);
    expect(guideStep(g)).toBeNull();
    expect(look(g, { kind: "value" })).toBe(g);
  });
});
