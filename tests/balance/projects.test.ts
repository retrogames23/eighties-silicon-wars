// Großprojekte: gleiche Regeln für alle, Preis und Nutzen wachsen mit der Firma, keine Pflicht und kein Selbstläufer.

import { describe, it, expect } from "vitest";
import { GameMechanics, type Competitor } from "@/lib/game/GameMechanics";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { rivalsOf, toMarketFirms } from "@/lib/game/CompetitorAI";
import {
  advanceMegaProjects, bestProject, cancelProject, canStartProject, levelOf, MAX_LEVEL, MEGA_PROJECTS, projectBonus,
  playerProjectFirm, projectCost, projectDef, projectOutlook, startProject, type MegaProjects,
} from "@/lib/game/Projects";
import { newGame, playGame, TECH_LEADER, withProjects, type Bot, type Game } from "./bots";

/** Teure Geräte mit viel Spanne, und billige, bei denen die Teile zählen. */
const PREMIUM = { yearRevenue: 80_000_000, productionShare: 0.3 };
const BUDGET = { yearRevenue: 80_000_000, productionShare: 0.6 };
const os = projectDef("os"), net = projectDef("distribution");
const next = (g: Game, r: any): Game => ({ ...r.updatedGameState, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) });

/** Baut eine Stufe fertig und zählt die Raten. */
function finish(projects: MegaProjects, revenue: number) {
  let paid = 0, quarters = 0, now = projects;
  while (Object.values(now).some(s => s!.status === "building")) {
    const r = advanceMegaProjects(now, revenue);
    paid += r.effects.buildCost; quarters++; now = r.next;
  }
  return { projects: now, paid, quarters };
}

describe("Regeln der Großprojekte", () => {
  it("der Preis wächst mit dem Umsatz, hat eine Untergrenze und steht ab Baubeginn fest", () => {
    expect(projectCost(os, {}, { yearRevenue: 0 })).toBe(os.cost);
    expect(projectCost(os, {}, { yearRevenue: 200_000_000 })).toBe(200_000_000 * os.costShare);
    const { paid, quarters, projects } = finish(startProject({}, "os", 200_000_000), 1);
    expect(paid).toBe(200_000_000 * os.costShare);
    expect(quarters).toBe(os.buildQuarters);
    expect(levelOf(projects.os)).toBe(1);
  });

  it("wirkt erst nach Fertigstellung; ein Ausbau unterbricht die fertige Stufe nicht, und jede weitere bringt weniger", () => {
    let projects = startProject({}, "distribution", 0);
    expect(projectBonus(projects)).toEqual(projectBonus({}));
    const gains: number[] = [];
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const before = projectBonus(projects).pull;
      projects = finish(projects, 0).projects;
      gains.push(projectBonus(projects).pull - before);
      const reached = projectBonus(projects);
      projects = startProject(projects, "distribution", 0);
      expect(projectBonus(projects)).toEqual(reached);
    }
    expect(gains[0]).toBeGreaterThan(gains[1]);
    expect(gains[1]).toBeGreaterThan(gains[2]);
    expect(canStartProject(net, 1990, 1e9, 9, projects, 0).reason).toBe("complete");
  });

  it("Lizenzen und Betriebskosten wachsen mit der Firma", () => {
    const small = finish(startProject({}, "os", 10_000_000), 0).projects;
    const large = finish(startProject({}, "os", 200_000_000), 0).projects;
    const a = advanceMegaProjects(small, 10_000_000).effects, b = advanceMegaProjects(large, 200_000_000).effects;
    expect(b.licenseIncome).toBe(20 * a.licenseIncome);
    expect(b.upkeep).toBeGreaterThan(a.upkeep);
  });

  it("ein Baubeginn lässt sich zurücknehmen, solange noch nichts bezahlt ist", () => {
    expect(cancelProject(startProject({}, "os", 0), "os")).toEqual({});
    const done = finish(startProject({}, "os", 0), 0).projects;
    const back = cancelProject(startProject(done, "os", 0), "os");
    expect(projectBonus(back)).toEqual(projectBonus(done));
    expect(advanceMegaProjects(back, 0).effects.upkeep).toBe(advanceMegaProjects(done, 0).effects.upkeep);
    const paid = advanceMegaProjects(startProject({}, "os", 0), 0).next;
    expect(cancelProject(paid, "os")).toEqual(paid);
  });

  it("alte Spielstände: fertige Projekte wirken als Stufe 1, laufende kosten wie bisher", () => {
    const old: MegaProjects = { fab: { status: "done", quartersDone: 4 }, os: { status: "building", quartersDone: 3 } };
    expect(levelOf(old.fab)).toBe(1);
    const r = advanceMegaProjects(old, 0);
    expect(r.effects.bomMultiplier).toBeCloseTo(1 - projectDef("fab").parts);
    expect(r.effects.buildCost).toBe(os.cost / os.buildQuarters);
    expect(r.effects.upkeep).toBe(projectDef("fab").oldUpkeep);
    expect(levelOf(r.next.os)).toBe(1);
  });

  it("die Schätzung rät rechtzeitig zu und kurz vor Schluss ab", () => {
    for (const def of MEGA_PROJECTS) {
      const firm = def.id === "fab" ? BUDGET : PREMIUM;
      expect(projectOutlook(def, {}, firm, def.minYear, 1).gain).toBeGreaterThan(0);
      expect(projectOutlook(def, {}, firm, 1992, 2).gain).toBeLessThan(0);
    }
    expect(bestProject({}, BUDGET, 1988, 1, 1e9)).toBe("fab");
    expect(bestProject({}, PREMIUM, 1984, 4, 1e9)).toBeNull();
    expect(bestProject({}, PREMIUM, 1988, 1, 1e9)).not.toBeNull();
    expect(bestProject({}, PREMIUM, 1988, 1, 1000)).toBeNull();
    expect(bestProject(startProject({}, "os", 0), PREMIUM, 1988, 1, 1e9)).toBeNull();
  });
});

describe("Die Schätzung", () => {
  it("rechnet mit dem wachsenden Markt: Früher gebaut bringt dasselbe Projekt mehr im Jahr", () => {
    const early = projectOutlook(net, {}, PREMIUM, 1986, 1), late = projectOutlook(net, {}, PREMIUM, 1991, 1);
    expect(early.yearly).toBeGreaterThan(late.yearly);
  });

  it("zählt nur den Anteil, der dem Spieler noch gehört", () => {
    const whole = projectOutlook(net, {}, PREMIUM, 1987, 1), part = projectOutlook(net, {}, { ...PREMIUM, ownShare: 0.6 }, 1987, 1);
    expect(part.gain).toBeCloseTo(whole.gain * 0.6, -1);
    expect(part.yearly).toBe(whole.yearly);
    const g = { revenueHistory: [1], company: {}, vcRounds: [{ status: "accepted", offered_equity_pct: 25 }] };
    expect(playerProjectFirm(g as never).ownShare).toBeCloseTo(0.75);
  });

  it("trifft im Mittel, was ein früher Bau wirklich bringt", async () => {
    let said = 0, real = 0;
    const games = 10;
    for (let i = 0; i < games; i++) {
      const plain = await playGame(TECH_LEADER, "easy", `schaetzung${i}`);
      const built = await playGame({
        name: "ein Projekt", play: async (g, t) => {
          await TECH_LEADER.play(g, t);
          if (g.year !== 1986 || g.quarter !== 1) return;
          const firm = playerProjectFirm(g);
          said += projectOutlook(os, {}, firm, 1986, 1).gain / games;
          g.megaProjects = startProject({}, "os", firm.yearRevenue);
        },
      }, "easy", `schaetzung${i}`);
      real += (built.end.finalResults!.companyValue - plain.end.finalResults!.companyValue) / games;
    }
    expect(said).toBeGreaterThan(0);
    expect(real).toBeGreaterThan(0);
    expect(Math.abs(said - real)).toBeLessThan(15_000_000);
  }, 40_000);
});

describe("Projekte im Spiel", () => {
  it("Raten, Betrieb und Lizenzen stehen in der Abrechnung des Spielers", async () => {
    let g = newGame("easy", "projekt");
    for (let t = 0; t < 12; t++) { TECH_LEADER.play(g, t); g = next(g, await GameMechanics.processQuarterTurn(g)); }
    const revenue = (g.revenueHistory as number[]).reduce((a, b) => a + b, 0);
    const plain = await GameMechanics.processQuarterTurn(g);
    const built = finish(startProject({}, "os", revenue), 0).projects;
    const r = await GameMechanics.processQuarterTurn({ ...g, megaProjects: startProject(built, "distribution", revenue) });
    const expected = advanceMegaProjects(startProject(built, "distribution", revenue), revenue).effects;
    expect(r.quarterResults.expenses.megaProjects).toBe(expected.buildCost + expected.upkeep);
    expect(expected.licenseIncome).toBeGreaterThan(0);
    const units = (x: any) => x.quarterResults.modelResults.reduce((s: number, m: any) => s + m.unitsSold, 0);
    expect(units(r)).toBeGreaterThanOrEqual(units(plain));
  });

  it("Rivalen bauen nach denselben Regeln: mit Grund, bezahlter Rate und Wirkung am Markt", async () => {
    let g = newGame("normal", "rivalenprojekt");
    let started = 0, finished = 0;
    for (let t = 0; t < 38; t++) {
      await TECH_LEADER.play(g, t);
      const before = g.competitors as Competitor[] | undefined;
      g = next(g, await GameMechanics.processQuarterTurn(g));
      for (const f of g.competitors as Competitor[]) {
        const old = before?.find(x => x.id === f.id);
        for (const m of (f.moves ?? []).filter(m => m.kind === "new_project")) {
          started++;
          expect(m.reason).toBe("long_term");
          expect(f.projects![m.project!]!.status).toBe("building");
          expect(g.year).toBeGreaterThanOrEqual(projectDef(m.project!).minYear);
        }
        if (!old || old.status === "bankrupt" || !old.projects) continue;
        const due = advanceMegaProjects(old.projects, 0).effects;
        if (projectBonus(old.projects).licence === 0) expect(f.books!.projects).toBe(due.buildCost + due.upkeep);
        finished += Object.values(f.projects ?? {}).filter(s => levelOf(s) > 0).length;
      }
    }
    expect(started).toBeGreaterThan(3);
    expect(finished).toBeGreaterThan(0);
    const profile = getDifficultyFromGameState(g);
    const rivals = rivalsOf(g.competitors, profile, g.year, g.quarter).filter(r => r.status !== "bankrupt");
    const pull = (list: Competitor[]) => toMarketFirms(list, profile, g.year, g.quarter)[0].pull!;
    const done: MegaProjects = { distribution: { status: "done", quartersDone: 2, level: 1 } };
    expect(pull([{ ...rivals[0], projects: done }]) / pull([{ ...rivals[0], projects: {} }])).toBeCloseTo(1 + net.pull);
  }, 20_000);

  it("eine echte Entscheidung: der Schätzung folgen hilft, blind alles bauen schadet, ohne geht es auch", async () => {
    const play = async (bot: Bot) => {
      let value = 0, wins = 0;
      for (let i = 0; i < 10; i++) {
        const r = await playGame(bot, "normal", `projekte${i}`);
        value += r.end.finalResults!.companyValue;
        wins += Number(r.end.finalResults!.playerRank === 1);
      }
      return { value, wins };
    };
    const none = await play(TECH_LEADER);
    const advice = await play(withProjects(TECH_LEADER, 0.5));
    const all = await play(withProjects(TECH_LEADER, "all"));
    expect(advice.value).toBeGreaterThan(none.value * 1.03);
    expect(advice.value).toBeLessThan(none.value * 1.4);
    expect(all.value).toBeLessThan(none.value);
    expect(none.wins).toBeGreaterThan(0);
  }, 40_000);
});
