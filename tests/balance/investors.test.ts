// Investoren: berechneter Preis, Jahresziele, Mehrheit und Rückkauf.

import { describe, it, expect } from "vitest";
import { GameMechanics } from "@/lib/game";
import { canOrderLine, orderLine } from "@/lib/game/Capacity";
import { playerValue } from "@/lib/game/CompanyValue";
import {
  annualMeeting, buyBack, buybackCost, goalFor, invest, maxOffer, measures, negotiated, offerCash, openInvestors, pitchBlock, RATCHET, valuation,
} from "@/lib/game/Investors";
import { canStartProject, MEGA_PROJECTS } from "@/lib/game/Projects";
import { ACTIVE_STAKE, averageTrust, equityGivenAway, investorHelp, investorOf, investorsApprove, stakeOf } from "@/lib/game/Shareholders";
import { newGame, playGame, SENSIBLE_BOTS, TECH_LEADER, withInvestor, type Game } from "./bots";

const next = (g: Game, r: any): Game => ({ ...r.updatedGameState, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) });
const holder = (over: object = {}) => ({ id: "v", round_number: 1, investor: "charles", status: "accepted", offered_equity_pct: 20, stake_pct: 20, ...over }) as any;
const at = (over: object = {}): Game => ({ ...newGame("normal"), quarter: 4, year: 1985, profitHistory: [250_000, 250_000, 250_000, 250_000], ...over });
const goal = (target: number, kind = "profit", year = 1985) => ({ kind, year, target });

describe("Einstieg", () => {
  it("das Spiel berechnet den Preis aus Firmenwert und Aussichten", () => {
    const g = newGame("normal");
    const v = valuation(g);
    expect(v.value).toBe(playerValue(g).total);
    expect(v.total).toBe(v.value + v.prospects);
    expect(offerCash(g, 20)).toBe(Math.round(v.total * 0.2));
    // Mit der Zeit schwinden die Aussichten, ein schlechter Ruf drückt sie.
    expect(valuation({ ...g, year: 1988 }).prospects).toBeLessThan(v.prospects);
    expect(valuation({ ...g, company: { ...g.company, reputation: 20 } }).prospects).toBeLessThan(v.prospects);
  });

  it("die KI verschiebt den Preis höchstens um 10 %, was immer sie antwortet", () => {
    const answer = (m: any, accepted = true) => negotiated({ accepted, negotiated_valuation_multiplier: m });
    expect([answer(50), answer(0.1), answer(1.05), answer("Unsinn"), answer(1.3, false), negotiated(null)]).toEqual([1.1, 0.9, 1.05, 1, 0.9, 1]);
  });

  it("Geld kommt sofort, der Anteil fehlt im eigenen Firmenwert", () => {
    const g = newGame("normal");
    const after = invest(g, "veronica", 20);
    expect(after.company.cash).toBe(g.company.cash + offerCash(g, 20));
    expect(equityGivenAway(after.vcRounds)).toBe(20);
    expect(playerValue(after).total).toBe(Math.round(after.company.cash * 0.8));
    // Ohne volles Geschäftsjahr kommt das erste Ziel erst auf der Hauptversammlung.
    expect(after.vcRounds[0].goal).toBeUndefined();
    expect(openInvestors(after.vcRounds)).toEqual(["charles", "hiroshi"]);
    // Ab der Jahresmitte gilt das erste Ziel fürs nächste Jahr.
    const running = at({ quarter: 2 });
    expect(invest(running, "charles", 20).vcRounds[0].goal).toMatchObject({ kind: "profit", year: 1985, target: 1_100_000 });
    expect(invest({ ...running, quarter: 3 }, "charles", 20).vcRounds[0].goal.year).toBe(1986);
  });

  it("einmal je Quartal, jeder Investor nur einmal, höchstens 75 %", () => {
    let g = invest(newGame("normal"), "charles", 40);
    expect(pitchBlock(g)).toBe("talkedAlready");
    expect(invest(g, "veronica", 10)).toBe(g);
    g = { ...g, quarter: 2 };
    expect(invest(g, "charles", 10)).toBe(g);
    expect(maxOffer(g.vcRounds)).toBe(35);
    g = { ...invest(g, "veronica", 90), quarter: 3 };
    expect(equityGivenAway(g.vcRounds)).toBe(75);
    expect(pitchBlock(g)).toBe("tooMuch");
    expect(pitchBlock({ ...newGame("normal"), company: { ...newGame("normal").company, cash: -1e8 } })).toBe("worthless");
  });

  it("ein abgelehntes Angebot sperrt bis zum nächsten Quartal, ein offenes lässt sich annehmen", () => {
    const g = newGame("normal");
    const talk = { id: "t", round_number: 1, investor: "hiroshi", status: "in_progress", game_year: 1983, game_quarter: 1, offered_equity_pct: 20, negotiated_valuation_multiplier: 1.1 } as any;
    expect(pitchBlock({ ...g, vcRounds: [{ ...talk, status: "rejected" }] })).toBe("talkedAlready");
    const done = invest({ ...g, vcRounds: [talk] }, "hiroshi", 20, talk);
    expect(done.vcRounds.length).toBe(1);
    expect(done.vcRounds[0]).toMatchObject({ id: "t", status: "accepted", cash_received: Math.round(valuation(g).total * 1.1 * 0.2) });
  });
});

describe("Hauptversammlung", () => {
  it("erreichte Ziele verkleinern den Anteil, verfehlte vergrößern ihn", () => {
    const met = annualMeeting(at({ vcRounds: [holder({ goal: goal(1_000_000) })] }));
    expect(met.results[0]).toMatchObject({ met: true, stakeBefore: 20, stakeAfter: 20 * (1 - RATCHET), actual: 1_000_000 });
    const missed = annualMeeting(at({ vcRounds: [holder({ goal: goal(1_000_001) })] }));
    expect(missed.results[0]).toMatchObject({ met: false, stakeAfter: 22 });
    expect(missed.vcRounds![0].trust!).toBeLessThan(met.vcRounds![0].trust!);
    // Danach steht das Ziel fürs nächste Jahr fest.
    expect(met.vcRounds![0].goal).toMatchObject({ kind: "profit", year: 1986, target: 1_100_000 });
  });

  it("erreichte Ziele drücken niemanden unter den Mindestanteil, verfehlte nie über 75 %", () => {
    expect(stakeOf(annualMeeting(at({ vcRounds: [holder({ stake_pct: ACTIVE_STAKE + 0.2, goal: goal(1) })] })).vcRounds![0])).toBe(ACTIVE_STAKE);
    const rounds = ["charles", "veronica"].map((investor, i) => holder({ id: investor, investor, stake_pct: 37, goal: goal(1e9, i ? "share" : "profit") }));
    expect(equityGivenAway(annualMeeting(at({ vcRounds: rounds })).vcRounds)).toBeLessThanOrEqual(75);
  });

  it("Ziele passen zur Firma: aus dem letzten Jahr und vom besten Gerät der Rivalen", () => {
    const g = at({ unitHistory: [10, 10, 10, 10], rivalUnitHistory: { ibm: [90, 90, 90, 90] }, competitors: [{ status: "active", models: [{ performance: 60 }] }, { status: "bankrupt", models: [{ performance: 90 }] }] });
    expect(goalFor(g, "share", 1986)!.target).toBe(11);
    expect(goalFor({ ...g, unitHistory: [90, 90, 90, 90] }, "share", 1986)!.target).toBe(12.5);
    expect(goalFor(g, "technology", 1986)!.target).toBe(60);
    // Nach einem Verlustjahr ist ein kleiner Gewinn genug, nach 1992 gibt es keine Ziele.
    expect(goalFor(at({ profitHistory: [-5e6] }), "profit", 1986)!.target).toBeGreaterThan(0);
    expect(goalFor(g, "profit", 1993)).toBeNull();
    expect(measures({ ...g, models: [{ status: "discontinued", performance: 99 }, { status: "released", performance: 40 }] }).technology).toBe(40);
  });

  it("wird im echten vierten Quartal abgerechnet und nur dort", async () => {
    let g = invest(newGame("normal", "treffen"), "charles", 20);
    for (let q = 1; q <= 8; q++) {
      await SENSIBLE_BOTS[2].play(g, q - 1);
      const r: any = await GameMechanics.processQuarterTurn(g);
      expect(r.quarterResults.investorGoals.length).toBe(q === 8 ? 1 : 0);
      g = next(g, r);
    }
    expect(g.vcRounds[0].results).toHaveLength(1);
    expect(g.vcRounds[0].goal.year).toBe(1985);
    expect(g.vcRounds[0].results[0].actual).toBe(g.profitHistory.reduce((s: number, p: number) => s + p, 0));
  });

  it("Runden aus alten Spielständen behalten ihren Anteil und bekommen ein Ziel", () => {
    const old = { id: "alt", round_number: 2, status: "accepted", offered_equity_pct: 25 } as any;
    expect([stakeOf(old), investorOf(old), equityGivenAway([old])]).toEqual([25, "veronica", 25]);
    const r = annualMeeting(at({ vcRounds: [old] }));
    expect(r.results).toEqual([]);
    expect(r.vcRounds![0]).toMatchObject({ goal: { kind: "share", year: 1986 } });
  });
});

describe("Mehrheit, Beitrag und Rückkauf", () => {
  it("ohne Mehrheit brauchen große Ausgaben Vertrauen", () => {
    const g = (trust: number, stake = 60): Game => ({ ...newGame("normal"), year: 1990, company: { cash: 1e9, reputation: 50 }, vcRounds: [holder({ stake_pct: stake, trust })] });
    expect([canOrderLine(g(80)), canOrderLine(g(20)), canOrderLine(g(20, 40))]).toEqual([true, false, true]);
    const refused = g(20);
    expect(orderLine(refused)).toBe(refused);
    expect(canStartProject(MEGA_PROJECTS[0], 1990, 1e9, 10, {}, 0, investorsApprove(refused.vcRounds)).reason).toBe("investors");
    expect(averageTrust([holder({ stake_pct: 30, trust: 100 }), holder({ stake_pct: 10, trust: 0 })])).toBe(75);
  });

  it("der Beitrag wirkt ab dem Mindestanteil und steht in der Quartalsrechnung", async () => {
    expect(investorHelp([holder({ stake_pct: 4.9 })])).toEqual({ pull: 1, parts: 1, admin: 1 });
    let g = newGame("normal", "hilfe");
    for (let t = 0; t < 6; t++) { SENSIBLE_BOTS[1].play(g, t); g = next(g, await GameMechanics.processQuarterTurn(g)); }
    const quarter = async (investor?: string) =>
      (await GameMechanics.processQuarterTurn({ ...g, vcRounds: investor ? [holder({ investor })] : [] }) as any).quarterResults;
    const plain = await quarter();
    expect((await quarter("charles")).expenses.bureaucracy).toBeLessThan(plain.expenses.bureaucracy);
    expect((await quarter("veronica")).totalUnitsSold).toBeGreaterThan(plain.totalUnitsSold);
    expect((await quarter("hiroshi")).supply.costFactor).toBeCloseTo(plain.supply.costFactor * 0.94, 5);
  });

  it("Rückkauf kostet mehr als der Verkauf brachte, bei Vertrauen weniger", () => {
    const g = newGame("normal");
    const sold = invest(g, "charles", 20);
    const [r] = sold.vcRounds;
    expect(buybackCost(sold, r, 20)).toBeGreaterThan(r.cash_received);
    expect(buybackCost(sold, { ...r, trust: 100 }, 20)).toBeLessThan(buybackCost(sold, r, 20));
    const back = buyBack(sold, r.id, 5);
    expect(stakeOf(back.vcRounds[0])).toBe(15);
    expect(back.company.cash).toBe(sold.company.cash - buybackCost(sold, r, 5));
    expect(buyBack({ ...sold, company: { ...sold.company, cash: 1 } }, r.id, 5).vcRounds).toBe(sold.vcRounds);
    const all = buyBack(sold, r.id, 100);
    expect(equityGivenAway(all.vcRounds)).toBe(0);
    // Wer ausgestiegen ist, bekommt kein Ziel mehr und steigt nicht wieder ein.
    expect(annualMeeting({ ...all, quarter: 4 }).results).toEqual([]);
    expect(openInvestors(all.vcRounds)).not.toContain("charles");
  });

  it("ein Investor ist weder Pflicht noch wertlos", async () => {
    const worth = async (bot: typeof TECH_LEADER) => {
      let sum = 0;
      for (let i = 0; i < 6; i++) sum += (await playGame(bot, "normal", `s${i}`)).end.finalResults!.companyValue;
      return sum;
    };
    const alone = await worth(TECH_LEADER);
    for (const id of ["charles", "veronica", "hiroshi"] as const) {
      const ratio = await worth(withInvestor(id)) / alone;
      expect(ratio).toBeGreaterThan(0.85);
      expect(ratio).toBeLessThan(1.15);
    }
  }, 30_000);
});
