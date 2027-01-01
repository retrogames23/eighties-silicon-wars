// Was der Quartalsbericht erzählt: Ereignisse der Runde und die größte Lücke.

import { describe, expect, it } from "vitest";
import { biggestGap, turnNotes } from "@/lib/game/ReportStory";
import { newGame } from "./bots";

/* eslint-disable @typescript-eslint/no-explicit-any */
const model = (status: string) => ({ id: "eins", name: "Eins", status });
const turn = (cash: number, netCashFlow: number, more: any = {}): any => ({
  quarterResults: { netCashFlow, ...more.results }, newCustomChip: null, updatedCompetitors: [],
  updatedGameState: { ...newGame("normal"), company: { ...newGame("normal").company, cash }, models: more.models ?? [] },
});
const before = { ...newGame("normal"), competitors: [], models: [model("development")] };
const kinds = (r: any) => turnNotes(before, r).map(n => n.kind);
const segment = (buyers: number, own: number, unaware: number, nothing: number, missed: number) => ({ buyers, own, unaware, nothing, missed, lost: [] });
const none = segment(0, 0, 0, 0, 0);

describe("Meldungen im Bericht", () => {
  it("schweigt, wenn nichts war", () => {
    expect(kinds(turn(500_000, -40_000, { models: [model("development")] }))).toEqual([]);
  });

  it("warnt erst, wenn das Geld wirklich knapp wird, und zählt die Quartale", () => {
    expect(kinds(turn(100_000, -50_000))).toEqual([]);
    expect(turnNotes(before, turn(70_000, -50_000))).toEqual([{ kind: "cashLow", tone: "bad", count: 2 }]);
    expect(turnNotes(before, turn(30_000, -50_000))).toEqual([{ kind: "cashLow", tone: "bad", count: 1 }]);
  });

  it("nennt das Schlechte vor dem Guten", () => {
    expect(kinds(turn(30_000, -50_000, { results: { loanInfo: { called: 1 } }, models: [model("released")] }))).toEqual(["loanCalled", "cashLow", "released"]);
  });
});

describe("Größte Lücke", () => {
  const gap = (after: number, gamer: any, business: any = none) => biggestGap({ after, segments: { gamer, business, workstation: none } } as any);

  it("nennt ausverkaufte Geräte zuerst", () => {
    expect(gap(900, segment(10_000, 900, 7_000, 1_000, 200))).toEqual({ kind: "missed", units: 200 });
  });
  it("übergeht ein paar einzelne, die leer ausgingen", () => {
    expect(gap(900, segment(10_000, 900, 7_000, 1_000, 20))).toEqual({ kind: "unaware", units: 7_000 });
  });
  it("betrachtet nur Zielgruppen, die bei uns kaufen", () => {
    expect(gap(900, segment(5_000, 900, 1_000, 500, 0), segment(90_000, 0, 90_000, 0, 0))).toEqual({ kind: "elsewhere", units: 2_600 });
  });
  it("findet auch ohne Verkauf eine Antwort", () => {
    expect(gap(0, segment(5_000, 0, 1_000, 3_500, 0))).toEqual({ kind: "nothing", units: 3_500 });
    expect(gap(0, none)).toBeNull();
  });
});
