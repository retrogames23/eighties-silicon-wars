import { expect, test } from "bun:test";
import { amend, begin, commit, decide, undo } from "@/lib/game/Decisions";

interface S { price: number; team: string[] }
const start = begin<S>({ price: 100, team: [] });
const price = (n: number) => (s: S) => ({ ...s, price: n });
const label = (key: string) => ({ key, text: key });

test("Jede Entscheidung lässt sich einzeln zurücknehmen", () => {
  const t = decide(decide(start, label("price"), price(110)), label("hire"), s => ({ ...s, team: ["Ada"] }));
  expect(undo(t).state).toEqual({ price: 110, team: [] });
  expect(undo(undo(undo(t)))).toEqual(start);
});

test("Mehrmals Plus tippen ist eine Entscheidung", () => {
  const t = [110, 120, 130].reduce((s, n) => decide(s, label("price"), price(n)), start);
  expect(t.past.length).toBe(1);
  expect(undo(t).state.price).toBe(100);
});

test("Ohne Änderung gibt es nichts zurückzunehmen", () => {
  expect(decide(start, label("price"), s => s).past).toEqual([]);
});

test("Endgültiges leert die Liste, Nachgeliefertes bleibt", () => {
  const t = decide(start, label("price"), price(110));
  expect(undo(commit(t, price(5)))).toEqual(begin({ price: 5, team: [] }));
  const late = amend(t, s => ({ ...s, team: ["Artikel"] }));
  expect(undo(late).state).toEqual({ price: 100, team: ["Artikel"] });
});
