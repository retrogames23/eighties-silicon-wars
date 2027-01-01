// Firmenwert als Siegbedingung und freie Preise.

import { describe, it, expect } from "vitest";
import { GameMechanics, type Competitor } from "@/lib/game";
import { companyValue, playerValue, PROFIT_MULTIPLE, rivalValue, valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID, priceHikeAnger } from "@/lib/game/Market";
import { parsePrice, priceGuide, withPrice } from "@/lib/game/ModelFactory";
import { LoanService } from "@/services/LoanService";
import { design, newGame, playGame, SENSIBLE_BOTS, available } from "./bots";

const turn = (g: any) => GameMechanics.processQuarterTurn(g);
const loan = (principal: number) => LoanService.create({ principal, annualRate: 0.12, quartersTotal: 8, year: 1983, quarter: 1 });
const round = (pct: number, status = "accepted") => ({ status, offered_equity_pct: pct }) as any;
const parts = (g: any) => (["cpu", "gpu", "memory", "sound", "storage"] as const).map(t => available(g, t)[0]);

/** Spielstand mit einem fertigen Gerät am Markt. */
async function selling() {
  let g = newGame("normal", "preis");
  design(g, parts(g), c => c * 2.5);
  for (let i = 0; i < 4 && !g.models.some((m: any) => m.status === "released"); i++) {
    const r = await turn(g);
    g = { ...r.updatedGameState, quarter: g.quarter + 1, competitors: r.updatedCompetitors };
  }
  return g;
}

describe("Firmenwert", () => {
  it("ist Kasse minus Schulden plus das Mehrfache des Jahresgewinns, mal eigenem Anteil", () => {
    const v = companyValue({ cash: 1000, debt: 300, profitHistory: [999, 10, 20, 30, 40], ownShare: 0.5 });
    expect(v.yearProfit).toBe(100);
    expect(v.total).toBe((1000 - 300 + 100 * PROFIT_MULTIPLE) / 2);
  });

  it("Verluste zählen nicht doppelt, und Investoren verkleinern keine Überschuldung", () => {
    expect(companyValue({ cash: 1000, profitHistory: [-500] }).total).toBe(1000);
    expect(companyValue({ cash: 0, debt: 800, ownShare: 0.5 }).total).toBe(-800);
  });

  it("ein Kredit macht nicht reicher, verkaufte Anteile kosten Wert", () => {
    const g = { ...newGame("normal"), profitHistory: [100_000] };
    const borrowed = { ...g, loans: [loan(500_000)], company: { ...g.company, cash: g.company.cash + 500_000 } };
    expect(playerValue(borrowed).total).toBe(playerValue(g).total);
    expect(playerValue({ ...g, vcRounds: [round(20), round(30, "rejected")] }).total).toBe(Math.round(playerValue(g).total * 0.8));
  });

  it("Entwicklungskosten und Zinsen mindern den Gewinn wie bei den Rivalen", async () => {
    const plain = await turn(newGame("normal", "x"));
    const g = newGame("normal", "x");
    design(g, parts(g), 900);
    const cost = g.models[0].developmentCost;
    expect(cost).toBeGreaterThan(0);
    expect((await turn(g)).updatedGameState.profitHistory[0]).toBe(plain.updatedGameState.profitHistory[0] - cost);

    const l = loan(200_000);
    const withLoan = await turn({ ...newGame("normal", "x"), loans: [l] });
    expect(plain.updatedGameState.profitHistory[0] - withLoan.updatedGameState.profitHistory[0]).toBeCloseTo(200_000 * 0.03, -1);
  });

  it("die Summe der Gewinne erklärt Kasse und Lager nach Abzug der Schulden", async () => {
    let g = newGame("easy", "summe");
    const start = g.company.cash;
    let profits = 0;
    for (let t = 0; t < 12; t++) {
      await SENSIBLE_BOTS[1].play(g, t);
      const r = await turn(g);
      profits += r.updatedGameState.profitHistory.at(-1);
      g = { ...r.updatedGameState, competitors: r.updatedCompetitors, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) };
    }
    expect(Math.abs(g.company.cash + g.stockBookValue - LoanService.outstandingDebt(g.loans) - start - profits)).toBeLessThan(20);
  });

  it("die Schlusswertung ordnet nach Wert, nicht nach Marktanteil", async () => {
    const { game, end } = await playGame(SENSIBLE_BOTS[0], "normal", "s1");
    const { ranking, playerRank, companyValue: value } = end.finalResults!;
    expect(ranking.length).toBe(8);
    expect(ranking.map(r => r.value)).toEqual([...ranking.map(r => r.value)].sort((a, b) => b - a));
    expect(ranking[playerRank - 1]).toMatchObject({ id: PLAYER_ID, value });
    expect(ranking.map(r => r.marketShare)).not.toEqual([...ranking.map(r => r.marketShare)].sort((a, b) => b - a));
    // Nach dem Ende gespeichert und neu geladen: dieselbe Wertung.
    const again = await turn(game);
    expect(again.gameEndCondition!.finalResults!.ranking.map(r => [r.id, r.value])).toEqual(ranking.map(r => [r.id, r.value]));
  });

  it("Pleitefirmen sind wertlos und stehen hinten, selbst hinter einem verschuldeten Spieler", () => {
    const broke = { id: "garage", name: "Pixel Garage", status: "bankrupt", cash: 5e6, marketShare: 0 } as Competitor;
    expect(rivalValue(broke)).toBe(0);
    const g = newGame("normal");
    const ranking = valueRanking({ ...g, company: { ...g.company, cash: -100 } }, [broke]);
    expect(ranking.map(r => r.id)).toEqual([PLAYER_ID, "garage"]);
  });
});

describe("Preise", () => {
  it("eine Preisänderung wirkt noch im selben Quartal", async () => {
    const g = await selling();
    const m = g.models[0];
    const units = async (price: number) => (await turn({ ...g, models: withPrice(g.models, m.id, price) })).quarterResults.totalUnitsSold;
    const [cheap, normal, dear] = [await units(m.price * 0.8), await units(m.price), await units(m.price * 1.3)];
    expect(cheap).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(dear);
  });

  it("alte Verkäufe behalten ihren Umsatz, eingestellte Geräte ihren Preis", async () => {
    const g = await selling();
    const before = g.models[0].lifetimeRevenue;
    const after = await turn({ ...g, models: withPrice(g.models, g.models[0].id, 1) });
    expect(after.updatedGameState.models[0].lifetimeRevenue).toBe(before + after.quarterResults.totalUnitsSold);
    const old = [{ ...g.models[0], status: "discontinued" }];
    expect(withPrice(old, old[0].id, 1)).toEqual(old);
  });

  it("die Empfehlung liegt über den Kosten und folgt dem Alter des Geräts nach unten", async () => {
    const m = (await selling()).models[0];
    const now = priceGuide(m, 1983, 4), later = priceGuide(m, 1985, 4);
    expect(now.recommended).toBeGreaterThan(now.breakEven);
    expect(later.recommended).toBeLessThan(now.recommended);
  });

  it("ein Verkauf zum kostendeckenden Preis bringt genau nichts ein", async () => {
    const g = await selling();
    const m = g.models[0];
    const { costFactor } = (await turn(g)).quarterResults.supply;
    const { breakEven } = priceGuide(m, g.year, g.quarter, costFactor);
    const { quarterResults: q } = await turn({ ...g, models: withPrice(g.models, m.id, breakEven) });
    expect(q.totalUnitsSold).toBeGreaterThan(0);
    // Herstellung nur der verkauften Geräte; der Rest liegt noch im Lager.
    const left = q.modelResults[0].profit - q.expenses.bureaucracy;
    expect(Math.abs(left)).toBeLessThan(q.totalRevenue * 0.01);
  });

  it("nur sprunghafte Preiserhöhungen kosten Ruf", async () => {
    const g = await selling();
    const m = g.models[0];
    const reputation = async (factor: number) =>
      (await turn({ ...g, models: withPrice(g.models, m.id, m.price * factor) })).updatedGameState.company.reputation;
    expect(priceHikeAnger(m.lastQuarterPrice, m.price * 1.1)).toBeCloseTo(0);
    expect(await reputation(1.5)).toBeLessThan(await reputation(1.1) - 5);
    // Neue Geräte und alte Spielstände haben keinen Vergleichspreis.
    expect(priceHikeAnger(undefined, 1000)).toBe(0);
  });

  it("unbrauchbare Eingaben ergeben keinen Preis", () => {
    for (const bad of ["", " ", "0", "-5", "abc", "1e999"]) expect(parsePrice(bad)).toBeNull();
    expect(parsePrice("499.6")).toBe(500);
  });
});
