// ============================================================================
// Desk — was in diesem Quartal zu entscheiden ist, das Wichtigste zuerst.
//
// Jeder Vorschlag stammt aus einer Rechnung, die es im Spiel schon gibt (Prognose,
// Preis- und Budgetempfehlung, Amortisation, Projektschätzung). Hier wird nur
// ausgewählt und geordnet. `accept` ist der eine Tipp, der den Vorschlag übernimmt;
// ohne `accept` muss der Spieler selbst wählen.
// ============================================================================

import { AREA_TO_ROLE, recommendHiring, summarize, type BudgetArea } from "@/lib/game/BudgetRules";
import { promisedFor } from "@/lib/game/BigOrders";
import { canOrderLine, LINE, orderLine, lineCost } from "@/lib/game/Capacity";
import type { DecisionLabel } from "@/lib/game/Decisions";
import { getDifficultyFromGameState, quarterIndex } from "@/lib/game/Difficulty";
import { adviseFamily, familyOutlook } from "@/lib/game/Family";
import { expectedCashFlow, type Forecast } from "@/lib/game/Forecast";
import { upcomingThreats } from "@/lib/game/LateGame";
import { usualBuyers } from "@/lib/game/Market";
import { withGoal } from "@/lib/game/PriceGoals";
import type { GameState } from "@/lib/game/NewGame";
import { discontinue } from "@/lib/game/Production";
import {
  bestProject, canStartProject, MEGA_PROJECTS, playerProjectFirm, projectDef, projectOutlook, startProject, type MegaProjectId,
} from "@/lib/game/Projects";
import { investorsApprove } from "@/lib/game/Shareholders";
import { LoanService } from "@/services/LoanService";
import { StaffService, type Candidate, type StaffAggregate, type StaffRole } from "@/services/StaffService";
import type { ComputerModel } from "@/types/ComputerModel";
import { calcQuarterlyAnnuity, calculateLoanOffer, MIN_LOAN, type Loan } from "@/types/financing";

/** Blatt, Bereich oder Werkstatt, wo die Einzelheiten stehen. */
export type Target =
  | { kind: "device" | "rival" | "investor"; id: string }
  | { kind: "area"; area: BudgetArea }
  | { kind: "segment"; segment: "gamer" | "business" | "workstation" }
  | { kind: "capacity" | "supply" | "families" | "credit" | "loan" | "pitch" | "projects" | "sales" | "value" | "account" | "reports" | "headquarters" | "order" | "pact" | "forecast" | "advisor" }
  | { kind: "tab"; tab: "development" | "market" | "management" | "financing" }
  | { kind: "workshop"; family?: string };

export type DeskTone = "urgent" | "normal" | "info";

export interface DeskItem {
  id: string;
  /** Texte unter `desk:items.<text>`. */
  text: string;
  tone: DeskTone;
  params: Record<string, string | number>;
  target: Target;
  accept?: { label: DecisionLabel; change: (g: GameState) => GameState };
}

const AREAS = Object.keys(AREA_TO_ROLE) as BudgetArea[];
const areaOf = (role: StaffRole) => AREAS.find(a => AREA_TO_ROLE[a] === role)!;
const END = quarterIndex(1992, 4);
/** Kleinere Abweichungen von der Empfehlung sind keine Entscheidung wert. */
const PRICE_GAP = 0.05;
const BUDGET_GAP = 0.15;
/** Weniger Vorteil ist den Tipp nicht wert ($ im Quartal). */
const MIN_GAIN = 500;
/** So lange verkauft sich ein Gerät gut, bevor ein Nachfolger fällig wird (Quartale). */
const SUCCESSOR_AFTER = 4;
/** Länger darf eine Montagelinie nicht brauchen, bis sie sich bezahlt macht. */
const LINE_PAYBACK = 12;
/** So viele Quartale Absatz dürfen auf Lager liegen. */
const STOCK_QUARTERS = 3;
/** Laufzeit des vorgeschlagenen Kredits (Quartale). */
const LOAN_TERM = 12;
/** Ein altes Gerät, das weniger als diesen Anteil des neuesten umsetzt, macht nur noch Arbeit. */
const RETIRE_AFTER = 6;
const RETIRE_SHARE = 0.25;
/** Darunter wirkt das Team spürbar schwächer. */
const LOW_MORALE = 40;

export const nameOf = (m: ComputerModel) => m.displayName || m.name;
const selling = (g: GameState) => g.models.filter(m => m.status === "released");

/** Wer sich in diesem Quartal noch bewirbt. */
export const applicants = (g: GameState): Candidate[] =>
  StaffService.generateCandidates(g.year, g.quarter, g.seedSalt ?? "").filter(c => !g.staff.some(m => m.id === c.id));

/** Entwurf in die Entwicklung geben; er wird sofort bezahlt. */
export const withModel = (g: GameState, model: ComputerModel): GameState =>
  ({ ...g, models: [...g.models, model], company: { ...g.company, cash: g.company.cash - model.developmentCost } });

export const withStaff = (g: GameState, staff: GameState["staff"]): GameState =>
  ({ ...g, staff, company: { ...g.company, employees: staff.length } });
export const hire = (g: GameState, c: Candidate): GameState =>
  withStaff(g, [...g.staff, StaffService.hire(c, g.year, g.quarter)]);

export const budgetSummary = (g: GameState, agg: StaffAggregate = StaffService.aggregate(g.staff)) =>
  summarize(g.budget, agg, {
    cash: g.company.cash, lastQuarterRevenue: g.company.monthlyIncome * 3,
    hasActiveModels: g.models.some(m => m.status !== "discontinued"),
  });

export const takeLoan = (g: GameState, loan: Loan): GameState =>
  ({ ...g, loans: [...(g.loans ?? []), loan], company: { ...g.company, cash: g.company.cash + loan.principal } });

/** Was die Bank heute böte. Alte Spielstände kennen nur das letzte Quartal. */
export const loanOffer = (g: GameState) => {
  const last = g.company.quarterlyRevenue ?? 0;
  return calculateLoanOffer(g.company.reputation, g.year, g.revenueHistory ?? (last > 0 ? [last] : []), LoanService.outstandingDebt(g.loans));
};

/** Geräte sind vor dem Verkauf zu bezahlen: Liegt weniger als ein Quartalsumsatz in der Kasse, hilft ein Bankkredit. */
function advisedLoan(g: GameState): { principal: number; annualRate: number } | null {
  if (g.company.cash >= (g.revenueHistory?.at(-1) ?? 0)) return null;
  const offer = loanOffer(g);
  const principal = Math.floor(Math.min(offer.maxPrincipal, offer.avgQuarterlyRevenue) / 10_000) * 10_000;
  if (!offer.eligible || principal < MIN_LOAN) return null;
  return { principal, annualRate: offer.annualRate };
}

// --- Regeln, die erst erscheinen, wenn sie zählen ------------------------------

const everSold = (g: GameState) => g.models.reduce((s, m) => s + (m.unitsSold ?? 0), 0);

export const shows = {
  families: (g: GameState) => g.models.some(m => m.status !== "development"),
  /** Bis zur Kleinserie gibt es weder Gebühr noch Engpass. */
  capacity: (g: GameState, f: Forecast | null) => !!f && (everSold(g) >= 500 || f.capacity.ordered > f.capacity.units / 2
    || f.capacity.now.lines + f.capacity.now.building.length > 0 || g.capacityPlan !== undefined),
  lines: (g: GameState, f: Forecast) => everSold(g) >= LINE.units || f.capacity.payback !== null
    || f.capacity.now.lines + f.capacity.now.building.length > 0,
  supply: (g: GameState) => everSold(g) > 0 || !!g.supply,
  projects: (g: GameState) => Object.keys(g.megaProjects ?? {}).length > 0
    || (everSold(g) > 0 && g.year >= Math.min(...MEGA_PROJECTS.map(p => p.minYear))),
};

// --- Die Liste -----------------------------------------------------------------

/** Wen die Firma als Nächstes braucht, mit Grund. */
function hiring(g: GameState, agg: StaffAggregate): { role: StaffRole; text: string; urgent: boolean }[] {
  const summary = budgetSummary(g, agg);
  const sells = selling(g).length > 0;
  const profit = g.profitHistory?.at(-1) ?? 0;
  const missing = (role: StaffRole) => agg.byRole[role] === 0;
  const out: { role: StaffRole; text: string; urgent: boolean }[] = [];
  const want = (role: StaffRole, text: string, urgent = false) => {
    if (!out.some(o => o.role === role)) out.push({ role, text, urgent });
  };
  for (const area of AREAS) {
    if (missing(AREA_TO_ROLE[area]) && g.budget[area] > 0) want(AREA_TO_ROLE[area], "hireWasted", true);
  }
  if (missing("engineer")) want("engineer", "hireFirst", true);
  if (missing("marketer")) want("marketer", "hireFirst", true);
  if (missing("support") && sells) want("support", "hireFirst");
  if (missing("researcher") && sells && profit > 50_000) want("researcher", "hireFirst");
  if (!missing("support") && (g.lastSupportCoverage ?? 1) < 0.6 && g.budget.support >= summary.areas.support.recommended) want("support", "hireSupport");
  const grown = recommendHiring(summary, agg, { activeModelsCount: g.models.filter(m => m.status !== "discontinued").length })
    .find(s => s.reason === "utilization" || s.reason === "multi-model");
  if (grown && !missing(grown.role)) want(grown.role, "hireMore");
  return out;
}

/** Was das Ziel „Gewinn“ bei Geräten mit Preis von Hand bewirken würde: neuer Preis und Mehreinnahmen in diesem Quartal. */
export type PriceGains = Record<string, { price: number; gain: number }>;

export async function priceGains(g: GameState, f: Forecast): Promise<PriceGains> {
  const gains: PriceGains = {};
  for (const m of selling(g).filter(m => !m.priceGoal)) {
    const followed = withGoal(g, m.id, "profit");
    const { price } = followed.models.find(x => x.id === m.id)!;
    if (Math.abs(price - m.price) >= m.price * PRICE_GAP) gains[m.id] = { price, gain: await expectedCashFlow(followed) - f.cashFlow.expected };
  }
  return gains;
}

export function deskItems(g: GameState, f: Forecast | null, gains: PriceGains = {}): DeskItem[] {
  const items: DeskItem[] = [];
  const { year, quarter } = g;
  const now = quarterIndex(year, quarter);
  const agg = StaffService.aggregate(g.staff);
  const cash = g.company.cash;
  const released = selling(g), developing = g.models.some(m => m.status === "development");

  // Team: die beste Bewerbung, die sich die Firma leisten kann.
  const pool = applicants(g);
  for (const { role, text, urgent } of hiring(g, agg)) {
    const best = pool.filter(c => c.role === role && c.salary_per_quarter <= cash / 4).sort((a, b) => b.skill - a.skill)[0];
    if (!best) continue;
    items.push({
      id: `hire:${role}`, text, tone: urgent ? "urgent" : "normal", target: { kind: "area", area: areaOf(role) },
      params: { area: areaOf(role), role, name: best.name, skill: best.skill, salary: best.salary_per_quarter },
      accept: { label: { key: `hire:${best.id}`, text: "hire", params: { name: best.name } }, change: s => hire(s, best) },
    });
  }

  if (agg.headcount > 0 && agg.averageMorale < LOW_MORALE) {
    items.push({ id: "morale", text: "morale", tone: "info", params: { morale: Math.round(agg.averageMorale) }, target: { kind: "tab", tab: "management" } });
  }

  if (released.length === 0 && !developing) {
    items.push({ id: "design", text: "design", tone: "urgent", params: {}, target: { kind: "workshop" } });
  }

  // Großkunden
  const offer = g.bigOrders?.offer, lacking = f?.bigOrder && f.bigOrder.units - f.bigOrder.delivered;
  if (offer && !offer.answer) {
    items.push({ id: "order", text: "order", tone: "normal", params: { client: offer.client, units: offer.units, price: offer.price }, target: { kind: "order" } });
  }
  const pact = g.pacts?.offer;
  if (pact && !pact.answer) {
    items.push({
      id: "pact", text: `pact.${pact.kind}`, tone: "normal", target: { kind: "pact" },
      params: pact.kind === "supplier" ? { maker: pact.maker, percent: Math.round(pact.discount * 100) } : { firm: pact.rival, chip: pact.chip.type },
    });
  }
  if (lacking) {
    items.push({ id: "orderShort", text: "orderShort", tone: "urgent", params: { client: f.bigOrder!.client, units: lacking, cost: f.bigOrder!.penalty }, target: { kind: "order" } });
  }

  // Geld
  const limited = f?.production.limitedBy ?? null;
  if (f && limited === "cash" && !g.operatingCredit && f.production.credit.limit > 0) {
    items.push({
      id: "credit", text: "credit", tone: "urgent", target: { kind: "credit" }, params: { limit: f.production.credit.limit },
      accept: { label: { key: "credit", text: "creditOn" }, change: s => ({ ...s, operatingCredit: true }) },
    });
  }
  if (f && f.failure !== "none") {
    items.push({ id: "cash", text: f.failure === "certain" ? "cashCertain" : "cashPossible", tone: "urgent", params: {}, target: { kind: "loan" } });
  }

  const loan = advisedLoan(g);
  if (loan && !items.some(i => i.id === "cash")) {
    items.push({
      id: "loan", text: "loan", tone: "normal", target: { kind: "loan" }, 
      params: { amount: loan.principal, payment: calcQuarterlyAnnuity(loan.principal, loan.annualRate, LOAN_TERM), count: LOAN_TERM },
      accept: { label: { key: "loan", text: "loan", params: { amount: loan.principal } }, 
        change: s => takeLoan(s, LoanService.create({ ...loan, quartersTotal: LOAN_TERM, year, quarter })),
      },
    });
  }

  // Geräte
  const ageOf = (m: ComputerModel) => now - quarterIndex(m.releaseYear, m.releaseQuarter);
  const newest = released.reduce<ComputerModel | null>((a, m) => !a || ageOf(m) < ageOf(a) ? m : a, null);
  for (const m of released) {
    const advice = m.priceGoal ? undefined : gains[m.id];
    if (advice && advice.gain >= MIN_GAIN) {
      items.push({
        id: `price:${m.id}`, text: "priceGoal", tone: "normal", target: { kind: "device", id: m.id },
        params: { name: nameOf(m), price: m.price, advised: advice.price, gain: advice.gain },
        accept: { label: { key: `price:${m.id}`, text: "price", params: { name: nameOf(m) } }, change: s => withGoal(s, m.id, "profit") },
      });
    }
    const plan = f?.models.find(p => p.id === m.id);
    if (!plan) continue;
    if (plan.produced < plan.wanted && (limited !== "cash" || g.operatingCredit)) {
      items.push({
        id: `short:${m.id}`, text: `short.${limited ?? "cash"}`, tone: "info", params: { name: nameOf(m), produced: plan.produced, wanted: plan.wanted },
        target: limited === "parts" ? { kind: "supply" } : limited === "capacity" ? { kind: "capacity" } : { kind: "device", id: m.id },
      });
    }
    const leading = f?.models.find(p => p.id === newest?.id);
    if (newest && leading && m !== newest && !promisedFor(g, m.id) && ageOf(m) >= RETIRE_AFTER && ageOf(newest) >= 1
      && plan.units.expected * m.price < RETIRE_SHARE * leading.units.expected * newest.price) {
      items.push({
        id: `retire:${m.id}`, text: "retire", tone: "normal", params: { name: nameOf(m), sold: Math.round(plan.units.expected) }, target: { kind: "device", id: m.id },
        accept: { label: { key: `retire:${m.id}`, text: "discontinue", params: { name: nameOf(m) } }, change: s => discontinue(s, m.id) },
      });
    } else if (plan.stock > STOCK_QUARTERS * Math.max(1, plan.units.expected)) {
      items.push({ id: `stock:${m.id}`, text: "stock", tone: "normal", params: { name: nameOf(m), stock: plan.stock, sold: Math.round(plan.units.expected) }, target: { kind: "device", id: m.id } });
    }
  }

  // Budgets, nur wo Leute dafür da sind
  const { areas } = budgetSummary(g, agg);
  const staffed = AREAS.filter(a => areas[a].hasGate);
  const advised = staffed.reduce((s, a) => s + areas[a].recommended, 0);
  const gap = staffed.reduce((s, a) => s + Math.abs(areas[a].recommended - areas[a].currentBudget), 0);
  if (advised > 0 && gap >= advised * BUDGET_GAP && (released.length > 0 || developing)) {
    const spent = staffed.reduce((s, a) => s + areas[a].currentBudget, 0);
    const first = [...staffed].sort((a, b) => Math.abs(areas[b].recommended - areas[b].currentBudget) - Math.abs(areas[a].recommended - areas[a].currentBudget))[0];
    items.push({
      id: "budgets", tone: "normal", target: { kind: "tab", tab: "management" }, params: { spent, advised, area: first },
      text: released.length > 0 && areas.marketing.hasGate && areas.marketing.currentBudget === 0 ? "budgetsUnknown"
        : advised > spent ? "budgetsUp" : advised < spent ? "budgetsDown" : "budgetsShift",
      accept: {
        label: { key: "budgets", text: "budgets" },
        change: s => ({ ...s, budget: { ...s.budget, ...Object.fromEntries(staffed.map(a => [a, areas[a].recommended])) } }),
      },
    });
  }

  // Nachfolger
  const age = newest ? ageOf(newest) : 0;
  if (newest && !developing && age >= SUCCESSOR_AFTER && END - now >= 3 && (!f || f.failure === "none")) {
    const family = adviseFamily(familyOutlook(g.models, g.owners, usualBuyers(year, quarter), year, quarter)) ?? undefined;
    items.push({ id: "successor", text: "successor", tone: "normal", params: { name: nameOf(newest), count: age }, target: { kind: "workshop", family } });
  }

  // Bauteile, Fertigung, Großprojekte
  if (f && f.supply.canSign && f.supply.signed === null && f.supply.advice && f.supply.recommended > 0) {
    const units = f.supply.recommended;
    items.push({
      id: "supply", text: f.supply.advice === "shortage_ahead" ? "supplyShortage" : "supplyCheap", tone: "normal",
      params: { units }, target: { kind: "supply" },
      accept: { label: { key: "supply", text: "supply" }, change: s => ({ ...s, supplyPlan: units }) },
    });
  }
  if (f && f.capacity.payback !== null && f.capacity.payback <= Math.min(LINE_PAYBACK, END - now - LINE.buildQuarters)
    && f.capacity.now.building.length === 0 && canOrderLine(g)) {
    items.push({
      id: "line", text: "line", tone: "normal", params: { cost: lineCost(year), count: f.capacity.payback }, target: { kind: "capacity" },
      accept: { label: { key: "line", text: "line" }, change: orderLine },
    });
  }
  const firm = playerProjectFirm(g), projects = g.megaProjects ?? {};
  const project: MegaProjectId | null = bestProject(projects, firm, year, quarter, cash);
  if (project && canStartProject(projectDef(project), year, cash, agg.byRole.researcher, projects, firm.yearRevenue, investorsApprove(g.vcRounds)).ok) {
    const { cost, gain } = projectOutlook(projectDef(project), projects, firm, year, quarter);
    items.push({
      id: `project:${project}`, text: "project", tone: "normal", params: { project, cost, gain }, target: { kind: "projects" },
      accept: {
        label: { key: `project:${project}`, text: "project", params: { project } },
        change: s => ({ ...s, megaProjects: startProject(s.megaProjects, project, playerProjectFirm(s).yearRevenue) }),
      },
    });
  }

  for (const th of upcomingThreats(year, quarter, getDifficultyFromGameState(g).rivalsFightBack, g.priceWars ?? [])) {
    items.push({
      id: `threat:${th.id}:${th.segment}`, text: th.kind === "disruption" ? `threat.${th.id}` : "threat.priceWar", tone: "info",
      params: { count: th.quartersAhead, segment: th.segment, firm: th.firmId ?? "" }, target: { kind: "tab", tab: "market" },
    });
  }

  const weight: Record<DeskTone, number> = { urgent: 0, normal: 1, info: 2 };
  return items.map((item, i) => ({ item, i })).sort((a, b) => weight[a.item.tone] - weight[b.item.tone] || a.i - b.i).map(x => x.item);
}

/** So viele Entscheidungen stehen noch an; bloße Hinweise zählen nicht. */
export const openDecisions = (items: DeskItem[]): number => items.filter(i => i.tone !== "info").length;
