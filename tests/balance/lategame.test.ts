import { describe, it, expect } from "vitest";
import { computeScaleCosts, maybeStartPriceWar, upcomingThreats } from "@/lib/game/LateGame";
import { advanceMegaProjects, canStartProject, MEGA_PROJECTS } from "@/lib/game/Projects";

const base = { year: 1983, unitHistory: [1000], supportBudget: 0, employees: 10, quarterRevenue: 0, activeModels: 1, periodCostBase: 100_000 };

describe("LateGame rules", () => {
  it("unsupported installed base costs far more warranty than a covered one", () => {
    const none = computeScaleCosts(base);
    const full = computeScaleCosts({ ...base, supportBudget: 3000 });
    expect(none.warrantyCost).toBe(10_500);
    expect(full.warrantyCost).toBe(1_500);
  });
  it("no bureaucracy cost up to 20 employees", () => {
    expect(computeScaleCosts({ ...base, employees: 20 }).bureaucracyCost).toBe(0);
    expect(computeScaleCosts({ ...base, employees: 21 }).bureaucracyCost).toBeGreaterThan(0);
  });
  it("each model beyond 4 adds 8% of period costs", () => {
    expect(computeScaleCosts({ ...base, activeModels: 5 }).portfolioComplexityCost).toBe(8_000);
  });
  it("price war only starts at 35% market share", () => {
    const seg = { gamer: 100, business: 0, workstation: 0 };
    expect(maybeStartPriceWar(1986, 1, true, 34, seg, [])).toBeNull();
    expect(maybeStartPriceWar(1986, 1, true, 35, seg, [])?.firmId).toBe("commodore");
  });
  it("advisor warns 1-2 quarters before the Macintosh disruption", () => {
    expect(upcomingThreats(1983, 3, true, []).some(t => t.id === "macintosh")).toBe(true);
    expect(upcomingThreats(1983, 3, 0, [])).toHaveLength(0);
  });
  it("chip factory unlocks 1987 and cuts component costs as announced when done", () => {
    const fab = MEGA_PROJECTS.find(p => p.id === "fab")!;
    expect(canStartProject(fab, 1986, 1e8, 10, {}, 0).reason).toBe("year");
    expect(canStartProject(fab, 1987, 1e8, 10, {}, 0).ok).toBe(true);
    const r = advanceMegaProjects({ fab: { status: "done", quartersDone: 4 } }, 0);
    expect(r.effects.bomMultiplier).toBeCloseTo(1 - fab.parts);
  });
});
