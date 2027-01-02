// ============================================================================
// Projects — Großprojekte, für Spieler und Rivalen nach denselben Regeln.
//
// Kosten wachsen mit dem Jahresumsatz, der Nutzen mit den eigenen Verkäufen. Jedes
// Projekt hat drei Stufen; jede weitere bringt weniger. `projectOutlook` schätzt, was
// ein Bau bis Ende 1992 am Firmenwert ändert, wenn die Firma mit dem Markt wächst:
// Der Spieler sieht diese Zahl, die Rivalen entscheiden danach.
// ============================================================================

import { quarterIndex } from "@/lib/game/Difficulty";
import { EconomyModel } from "@/components/EconomyModel";
import { PROFIT_MULTIPLE, PROFIT_QUARTERS } from "@/lib/game/CompanyValue";
import { baseBuyers, MARKET_SEGMENTS } from "@/lib/game/Market";
import { equityGivenAway } from "@/lib/game/Shareholders";
import type { VcRound } from "@/types/financing";

export type MegaProjectId = "fab" | "os" | "distribution" | "risc";

export interface MegaProjectDef {
  id: MegaProjectId;
  /** Mindestkosten der ersten Stufe und Anteil am Jahresumsatz; der höhere Betrag gilt. */
  cost: number;
  costShare: number;
  buildQuarters: number;
  minYear: number;
  minResearchStaff: number;
  /** Wirkung der ersten Stufe: Zugkraft, Teilekosten, Lizenzen (Anteil am Umsatz). */
  pull: number;
  parts: number;
  licence: number;
  /** Betriebskosten älterer Spielstände, die ihre Baukosten nicht kennen. */
  oldUpkeep: number;
}

export const MEGA_PROJECTS: MegaProjectDef[] = [
  { id: "distribution", cost: 4_680_000, costShare: 0.1521, buildQuarters: 2, minYear: 1985, minResearchStaff: 0, pull: 0.05, parts: 0, licence: 0, oldUpkeep: 100_000 },
  { id: "os", cost: 5_850_000, costShare: 0.1404, buildQuarters: 4, minYear: 1986, minResearchStaff: 3, pull: 0.03, parts: 0, licence: 0.0075, oldUpkeep: 150_000 },
  { id: "fab", cost: 9_360_000, costShare: 0.2223, buildQuarters: 4, minYear: 1987, minResearchStaff: 2, pull: 0, parts: 0.06, licence: 0, oldUpkeep: 400_000 },
  { id: "risc", cost: 14_040_000, costShare: 0.2457, buildQuarters: 6, minYear: 1988, minResearchStaff: 4, pull: 0.09, parts: 0, licence: 0, oldUpkeep: 250_000 },
];
export const projectDef = (id: MegaProjectId) => MEGA_PROJECTS.find(p => p.id === id)!;

/** Was jede Stufe im Vergleich zur ersten zusätzlich bringt und kostet. */
export const LEVEL_EFFECT = [1, 0.5, 0.3];
export const LEVEL_COST = [1, 0.6, 0.45];
export const MAX_LEVEL = LEVEL_EFFECT.length;
/** Betrieb je Quartal nach Fertigstellung, Anteil der Baukosten. */
export const UPKEEP_RATE = 0.0145;
/** So viele zusätzliche Käufer bringt 1 % mehr Zugkraft (%). */
const PULL_RESPONSE = 0.9;
const END = quarterIndex(1992, 4);
/** Jahr, ab dem `quarterIndex` zählt. */
const START_YEAR = 1983;

export interface MegaProjectState {
  status: "building" | "done";
  /** Bezahlte Raten der laufenden Stufe. */
  quartersDone: number;
  /** Fertige Stufen, Kosten der laufenden Stufe und Betriebskosten der fertigen. */
  level?: number;
  cost?: number;
  upkeep?: number;
}
export type MegaProjects = Partial<Record<MegaProjectId, MegaProjectState>>;

/** Ältere Spielstände kennen nur fertig oder im Bau. */
export const levelOf = (s: MegaProjectState | undefined): number => !s ? 0 : s.level ?? (s.status === "done" ? 1 : 0);
const effectAt = (level: number) => LEVEL_EFFECT.slice(0, level).reduce((a, b) => a + b, 0);

/** Zahlen einer Firma, nach denen sich Kosten und Nutzen richten. */
export interface ProjectFirm {
  yearRevenue: number;
  /** Herstellung und Versand der verkauften Geräte, Anteil am Umsatz. */
  productionShare: number;
  /** Anteil, der nicht an Investoren ging (0..1); ohne Angabe die ganze Firma. */
  ownShare?: number;
}

/** Hochgerechnet auf ein Jahr, solange weniger als vier Quartale vorliegen. */
export const projectFirm = (revenues: number[] | undefined, costOfSales: number): ProjectFirm => {
  const r = (revenues ?? []).slice(-4);
  const last = r.at(-1) ?? 0;
  return {
    yearRevenue: r.length > 0 ? r.reduce((a, b) => a + b, 0) / r.length * 4 : 0,
    productionShare: last > 0 ? Math.min(1, Math.max(0, costOfSales / last)) : 0.6,
  };
};

/** Kosten der nächsten Stufe. */
export const projectCost = (def: MegaProjectDef, projects: MegaProjects, firm: Pick<ProjectFirm, "yearRevenue">): number =>
  Math.round(Math.max(def.cost, def.costShare * firm.yearRevenue) * (LEVEL_COST[levelOf(projects[def.id])] ?? 0) / 10_000) * 10_000;

export interface ProjectBonus {
  /** Zugkraft der Geräte. */
  pull: number;
  /** Teilekosten. */
  parts: number;
  /** Lizenzeinnahmen, Anteil am Umsatz. */
  licence: number;
  /** Wirkung von Preiskriegen. */
  priceWar: number;
}

/** Was die fertigen Stufen bringen; ein laufender Ausbau stört sie nicht. */
export function projectBonus(projects: MegaProjects | undefined): ProjectBonus {
  const b: ProjectBonus = { pull: 1, parts: 1, licence: 0, priceWar: 1 };
  for (const def of MEGA_PROJECTS) {
    const e = effectAt(levelOf(projects?.[def.id]));
    b.pull *= 1 + def.pull * e;
    b.parts *= 1 - def.parts * e;
    b.licence += def.licence * e;
    if (def.id === "distribution" && e > 0) b.priceWar = 0.5;
  }
  return b;
}

/** Die Firma des Spielers, wie `projectOutlook` sie braucht. */
export const playerProjectFirm = (g: {
  revenueHistory?: number[];
  vcRounds?: VcRound[];
  company: object;
}): ProjectFirm => {
  const c = g.company as { lastQuarterCostOfSales?: number; lastQuarterExpenses?: { productCosts?: number } };
  // Ältere Spielstände kennen nur die Kosten der Fertigung.
  return {
    ...projectFirm(g.revenueHistory, c.lastQuarterCostOfSales ?? c.lastQuarterExpenses?.productCosts ?? 0),
    ownShare: Math.max(0, 1 - equityGivenAway(g.vcRounds) / 100),
  };
};

export interface MegaEffects {
  bomMultiplier: number;
  /** Zugkraft der eigenen Geräte bei der Kaufentscheidung. */
  pullMultiplier: number;
  priceWarDampen: number;
  licenseIncome: number;
  upkeep: number;
  /** Bau-Raten in diesem Quartal. */
  buildCost: number;
}

/** Ein Quartal: Raten, Betrieb, Lizenzen und Baufortschritt. Was fertig wird, wirkt ab dem nächsten. */
export function advanceMegaProjects(projects: MegaProjects, yearRevenue: number): { next: MegaProjects; effects: MegaEffects } {
  const bonus = projectBonus(projects);
  const next: MegaProjects = {};
  let upkeep = 0, buildCost = 0;
  for (const def of MEGA_PROJECTS) {
    const s = projects[def.id];
    if (!s) continue;
    const level = levelOf(s);
    const running = s.upkeep ?? (level > 0 ? def.oldUpkeep : 0);
    upkeep += running;
    if (s.status === "done") { next[def.id] = s; continue; }
    const cost = s.cost ?? def.cost;
    buildCost += Math.round(cost / def.buildQuarters);
    const quartersDone = s.quartersDone + 1;
    next[def.id] = quartersDone < def.buildQuarters ? { ...s, quartersDone }
      : { status: "done", quartersDone, level: level + 1, upkeep: running + Math.round(cost * UPKEEP_RATE) };
  }
  return {
    next,
    effects: {
      bomMultiplier: bonus.parts, pullMultiplier: bonus.pull, priceWarDampen: bonus.priceWar,
      licenseIncome: Math.round(bonus.licence * yearRevenue / 4), upkeep, buildCost,
    },
  };
}

export interface ProjectOutlook {
  cost: number;
  upkeep: number;
  /** Mehr Gewinn je Jahr, im Schnitt von der Fertigstellung bis Ende 1992. */
  yearly: number;
  /** Änderung des Firmenwerts bis Ende 1992, ohne den Teil der Investoren. */
  gain: number;
}

/** Käufer im Jahr bis einschließlich dieses Quartals; ein ganzes Jahr, damit die Saison nicht zählt. */
function yearBuyers(index: number): number {
  let sum = 0;
  for (let i = index - 3; i <= index; i++) {
    for (const segment of MARKET_SEGMENTS) sum += baseBuyers(segment, START_YEAR + Math.floor(i / 4), i % 4 + 1);
  }
  return sum;
}

/** Schätzung, wenn der Bau in diesem Quartal beginnt und die Firma nur so schnell wächst wie ihr Markt. */
export function projectOutlook(def: MegaProjectDef, projects: MegaProjects, firm: ProjectFirm, year: number, quarter: number): ProjectOutlook {
  const cost = projectCost(def, projects, firm);
  const step = LEVEL_EFFECT[levelOf(projects[def.id])] ?? 0;
  const upkeep = Math.round(cost * UPKEEP_RATE);
  const margin = Math.max(0, 1 - EconomyModel.ADMIN_SHARE - firm.productionShare);
  const perRevenue = step * (def.pull * PULL_RESPONSE * margin + def.parts * firm.productionShare + def.licence);
  const now = quarterIndex(year, quarter), buyersNow = yearBuyers(now - 1);
  const profitAt = (at: number) => firm.yearRevenue / 4 * yearBuyers(at) / buyersNow * perRevenue - upkeep;
  const first = Math.min(now + def.buildQuarters, END);
  const done = Array.from({ length: Math.max(0, END - now - def.buildQuarters + 1) }, (_, i) => profitAt(now + def.buildQuarters + i));
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  // Raten im Schlussjahr drücken auch den Gewinn, nach dem die Firma bewertet wird.
  const lateRates = Math.min(def.buildQuarters, Math.max(0, now + def.buildQuarters - 1 - (END - PROFIT_QUARTERS)));
  const gain = sum(done) + PROFIT_MULTIPLE * sum(done.slice(-PROFIT_QUARTERS)) - cost * (1 + PROFIT_MULTIPLE * lateRates / def.buildQuarters);
  return {
    cost, upkeep,
    yearly: Math.round(4 * (done.length > 0 ? sum(done) / done.length : profitAt(first))),
    gain: Math.round(gain * (firm.ownShare ?? 1)),
  };
}

export type ProjectBlock = "year" | "cash" | "staff" | "active" | "investors" | "complete";

export function canStartProject(
  def: MegaProjectDef, year: number, cash: number, researchStaff: number, projects: MegaProjects, yearRevenue: number, approved = true,
): { ok: boolean; reason?: ProjectBlock } {
  const s = projects[def.id];
  if (s?.status === "building") return { ok: false, reason: "active" };
  if (levelOf(s) >= MAX_LEVEL) return { ok: false, reason: "complete" };
  if (year < def.minYear) return { ok: false, reason: "year" };
  if (researchStaff < def.minResearchStaff) return { ok: false, reason: "staff" };
  if (cash < projectCost(def, projects, { yearRevenue }) / def.buildQuarters + 250_000) return { ok: false, reason: "cash" };
  if (!approved) return { ok: false, reason: "investors" };
  return { ok: true };
}

/** Beginnt die nächste Stufe; ihre Kosten stehen damit fest. */
export function startProject(projects: MegaProjects | undefined, id: MegaProjectId, yearRevenue: number): MegaProjects {
  const now = projects ?? {}, s = now[id], level = levelOf(s);
  if (s?.status === "building" || level >= MAX_LEVEL) return now;
  return { ...now, [id]: {
    status: "building", quartersDone: 0, level, cost: projectCost(projectDef(id), now, { yearRevenue }),
    ...(level > 0 && { upkeep: s!.upkeep ?? projectDef(id).oldUpkeep }),
  } };
}

/** Nimmt den Bau zurück, solange noch keine Rate bezahlt ist. */
export function cancelProject(projects: MegaProjects | undefined, id: MegaProjectId): MegaProjects {
  const { [id]: s, ...rest } = projects ?? {};
  if (!s || s.status !== "building" || s.quartersDone > 0) return projects ?? {};
  return levelOf(s) === 0 ? rest : { ...rest, [id]: { status: "done", quartersDone: projectDef(id).buildQuarters, level: s.level, upkeep: s.upkeep } };
}

/** Das Projekt, das einer Firma bis 1992 am meisten je Dollar bringt und das sie sich leisten will. */
export function bestProject(projects: MegaProjects, firm: ProjectFirm, year: number, quarter: number, budget: number): MegaProjectId | null {
  if (Object.values(projects).some(s => s!.status === "building")) return null;
  return MEGA_PROJECTS
    .filter(d => year >= d.minYear && levelOf(projects[d.id]) < MAX_LEVEL)
    .map(d => ({ id: d.id, ...projectOutlook(d, projects, firm, year, quarter) }))
    .filter(o => o.gain > 0 && o.cost <= budget)
    .sort((a, b) => b.gain / b.cost - a.gain / a.cost)[0]?.id ?? null;
}
