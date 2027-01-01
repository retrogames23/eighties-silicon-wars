import { expect, test } from "bun:test";
import { niceStep, stepFrom } from "@/lib/game/steps";

test("Plus und Minus springen in glatten Schritten", () => {
  expect([1, 24, 430, 940, 18_000, 250_000].map(n => niceStep(n))).toEqual([1, 1, 20, 50, 1000, 10_000]);
  expect(niceStep(940, 0.01)).toBe(10);
  expect(stepFrom(943, 1, 10)).toBe(950);
  expect(stepFrom(943, -1, 10)).toBe(940);
  expect(stepFrom(940, -1, 10)).toBe(930);
  expect(stepFrom(5, -1, 10)).toBe(0);
  expect(stepFrom(995, 1, 10, 0, 1000)).toBe(1000);
  expect(stepFrom(1000, 1, 10, 0, 1000)).toBe(1000);
});
