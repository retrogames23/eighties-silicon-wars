// Einzelne Spielregeln, die vor Stufe 1 falsch gerechnet wurden.

import { describe, it, expect } from "vitest";
import { GameMechanics } from "@/lib/game";
import { EconomyModel } from "@/components/EconomyModel";
import { buildModel, draftDevelopmentCost } from "@/lib/game/ModelFactory";
import { createNewGame } from "@/lib/game/NewGame";
import { isLegacySave, tickWorldEvents, withUniqueModelIds } from "@/lib/game/Playthrough";
import { capForArea, effectiveSpend, type BudgetArea } from "@/lib/game/BudgetRules";
import { HardwareManager } from "@/utils/HardwareManager";
import { LoanService } from "@/services/LoanService";
import { StaffService } from "@/services/StaffService";
import { available, design, newGame, playGame, SENSIBLE_BOTS } from "./bots";

const part = (g: any, type: any) => available(g, type)[0];
const released = (g: any, price: number) => {
  design(g, [part(g, "cpu"), part(g, "gpu"), part(g, "memory"), part(g, "sound"), part(g, "storage")], price);
  g.models = g.models.map((m: any) => ({ ...m, status: "released" }));
  return g;
};
const sell = async (price: number) => {
  const g = released(newGame("normal"), price);
  return (await GameMechanics.processQuarterTurn(g, [])).quarterResults;
};

describe("Preis und Absatz", () => {
  it("die Preisbereitschaft fällt stetig, auch jenseits des Höchstpreises", () => {
    for (const segment of ["gamer", "business", "workstation"]) {
      let last = Infinity;
      for (let price = 100; price < 50_000; price += 100) {
        const e = EconomyModel.calculatePriceElasticity(price, 2000, segment);
        expect(e).toBeLessThanOrEqual(last);
        last = e;
      }
      expect(last).toBeLessThan(0.001);
    }
  });

  // Unter 1.000 $ greift zusätzlich die gewollte Regel "zu billig für Profis".
  it("in der echten Runde kaufen bei höherem Preis nicht mehr Leute, bei Fantasiepreisen niemand", async () => {
    const units: number[] = [];
    for (const price of [560, 1200, 1500, 2000, 2500, 5000, 20_000, 100_000, 1_000_000]) units.push((await sell(price)).totalUnitsSold);
    for (let i = 1; i < units.length; i++) expect(units[i]).toBeLessThanOrEqual(units[i - 1]);
    expect(units[0]).toBeGreaterThan(1000);
    expect(units.at(-1)).toBe(0);
  });
});

describe("Entwicklungskosten", () => {
  it("sind spürbar und steigen mit der Leistung", () => {
    const g = newGame("normal");
    const cheap = draftDevelopmentCost([available(g, "cpu").at(-1)!], 1983);
    const strong = draftDevelopmentCost([part({ ...g, year: 1990 }, "cpu")], 1983);
    expect(cheap).toBeGreaterThanOrEqual(50_000);
    expect(strong).toBeGreaterThan(cheap);
  });

  it("werden einmal bezahlt, nicht noch einmal über die verkauften Geräte", () => {
    const model = { price: 600, developmentCost: 0 };
    const profit = (developmentCost: number) =>
      EconomyModel.calculateProfitBreakdown({ ...model, developmentCost }, 1000, 200, 0, 1983).netProfit;
    expect(profit(500_000)).toBe(profit(0));
  });
});

describe("Eigene Chips", () => {
  it("zählen mit Leistung und Kosten", () => {
    const chip = { id: "c1", name: "Testchip", type: "cpu", performance: 77, cost: 33 } as any;
    HardwareManager.setCustomChips([chip]);
    const found = HardwareManager.getAvailableComponents(1985, 1, [chip]).find(c => c.name.includes("Testchip"))!;
    expect(HardwareManager.getComponentByCPU(found.name)).toMatchObject({ performance: 77, cost: 33 });
    HardwareManager.setCustomChips([]);
    expect(HardwareManager.getComponentByCPU(found.name)?.performance).not.toBe(77);
  });
});

describe("Marktanteil und Spielende", () => {
  it("vergleicht die Stückzahlen desselben Quartals", async () => {
    const r = await sell(560);
    expect(r.marketShare).toBeGreaterThan(0);
    expect(r.marketShare).toBeLessThan(60);
  });

  it("das vierte Quartal 1992 wird gespielt und gewertet", async () => {
    const run = await playGame(SENSIBLE_BOTS[0], "easy");
    const last = run.quarters.at(-1);
    expect(run.turns).toBe(40);
    expect([last.year, last.quarter]).toEqual([1992, 4]);
    expect(last.totalUnitsSold).toBeGreaterThan(0);
    expect(run.end.outcome).toBe("win");
  });
});

describe("Kredite", () => {
  const loan = () => LoanService.create({ principal: 900_000, annualRate: 0.1, quartersTotal: 12, year: 1984, quarter: 1 });

  it("nach drei verpassten Raten wird die ganze Restschuld eingezogen", () => {
    let loans = [loan()];
    let paid = 0;
    for (let q = 0; q < 3; q++) {
      const r = LoanService.processQuarterPayments(loans, 0);
      loans = r.loans;
      paid += r.totalPaid;
    }
    expect(loans[0].status).toBe("defaulted");
    expect(paid).toBeGreaterThan(900_000);
    expect(LoanService.outstandingDebt(loans)).toBe(0);
  });

  it("pünktlich bezahlt ist ein Kredit nach der Laufzeit erledigt", () => {
    let loans = [loan()];
    for (let q = 0; q < 12; q++) loans = LoanService.processQuarterPayments(loans, 1e9).loans;
    expect(loans[0].status).toBe("paid_off");
  });

  it("ein geplatzter Kredit belastet das Konto in der echten Runde", async () => {
    const g = newGame("easy");
    g.company = { ...g.company, cash: 0 };
    g.loans = [{ ...loan(), consecutive_defaults: 2 }];
    const r = await GameMechanics.processQuarterTurn(g, []);
    expect(r.quarterResults.loanInfo.called).toBe(1);
    expect(r.updatedGameState.company.cash).toBeLessThan(-900_000);
  });
});

describe("Personal", () => {
  it("Budget ohne passende Fachkraft wirkt nicht, mit ihr schon", () => {
    const none = StaffService.aggregate([]);
    const engineer = StaffService.generateCandidates(1983, 1, "x").find(c => c.role === "engineer")!;
    const team = StaffService.aggregate([StaffService.hire(engineer, 1983, 1)]);
    const spend = (area: BudgetArea, agg: typeof team) =>
      effectiveSpend(50_000, capForArea(area, agg), capForArea(area, agg) > 0);
    expect(spend("development", none)).toBe(0);
    expect(spend("development", team)).toBeGreaterThan(0);
    expect(spend("marketing", team)).toBe(0);
  });

  it("jedes Quartal bewirbt sich jede Rolle", () => {
    for (let y = 1983; y <= 1992; y++) for (let q = 1; q <= 4; q++) {
      const roles = new Set(StaffService.generateCandidates(y, q, "x").map(c => c.role));
      expect(roles.size).toBe(4);
    }
  });
});

describe("Daten je Partie", () => {
  it("ein neues Spiel beginnt ohne Team, Schulden, Ereignisse und Chips", () => {
    const g = createNewGame("normal", { name: "Neu", logo: "" });
    expect([g.staff, g.loans, g.vcRounds, g.worldEvents, g.pressArticles, g.customChips, g.models]).toEqual([[], [], [], [], [], [], []]);
    expect(g.aiCompetitors.length).toBeGreaterThan(0);
    expect(createNewGame().seedSalt).not.toBe(g.seedSalt);
    expect(isLegacySave(g)).toBe(false);
    expect(isLegacySave({})).toBe(true);
  });

  it("zwei Geräte desselben Quartals haben eigene IDs; alte Spielstände werden repariert", () => {
    const g = newGame("normal");
    const draft = { name: "A", price: 500, components: [part(g, "cpu")], case: { id: "c", name: "C", type: "gamer", quality: 1, design: 1, price: 1 } as any, year: 1983, quarter: 1 };
    expect(buildModel(draft).id).not.toBe(buildModel(draft).id);
    const ids = withUniqueModelIds([{ id: "x" }, { id: "x" }, { id: "x-2" }]).map(m => m.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("Welt-Ereignisse laufen ab", () => {
    const e = { id: "e", remaining_quarters: 1, game_year: 1983, game_quarter: 1 } as any;
    expect(tickWorldEvents([e], 1983, 2)[0].remaining_quarters).toBe(0);
    expect(tickWorldEvents([{ ...e, remaining_quarters: 0 }], 1985, 2)).toEqual([]);
  });
});
