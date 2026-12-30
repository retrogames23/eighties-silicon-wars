// ============================================================================
// Chronicle — das Gedächtnis einer Partie: Jahresberichte, Jahresziel, Rückblick.
//
// `recordQuarter` läuft nach dem Rundenwechsel und schreibt nur mit; auf Verkäufe,
// Kasse und Rivalen hat hier nichts Einfluss. Was ein Großprojekt oder ein Investor
// gebracht hat, wird nicht geschätzt: Derselbe Markt wird noch einmal ohne die Hilfe
// gerechnet, die Differenz ist ihr Beitrag.
// ============================================================================

import { EconomyModel } from "@/components/EconomyModel";
import { companyValue, playerValue, valueRanking, type CompanyValue, type RankedCompany } from "@/lib/game/CompanyValue";
import type { Competitor, QuarterTurnResult } from "@/lib/game/GameMechanics";
import type { GoalResult } from "@/lib/game/Investors";
import { PLAYER_ID, resolveMarket } from "@/lib/game/Market";
import { trailingShares } from "@/lib/game/MarketShare";
import type { GameState } from "@/lib/game/NewGame";
import { clearanceValue } from "@/lib/game/Production";
import { projectBonus, type MegaProjectId } from "@/lib/game/Projects";
import type { SalesAnalysis, SalesChange } from "@/lib/game/SalesAnalysis";
import { accepted, investorHelp, investorOf } from "@/lib/game/Shareholders";

const LAST_YEAR = 1992;

/** Das nächste Etappenziel: die Firma direkt vor dir überholen oder Platz 1 halten. */
export interface YearGoal {
  year: number;
  rival: string;
  defend: boolean;
}

export type YearEvent = { quarter: number } & (
  | { kind: "device"; name: string }
  | { kind: "project" | "projectDone"; project: MegaProjectId; level: number }
  | { kind: "investor"; investor: string; amount: number }
  | { kind: "loan"; amount: number }
  | { kind: "line" }
  | { kind: "rivalGone"; rival: string });

export interface YearReport {
  year: number;
  /** Weniger als vier, wenn die Aufzeichnung mitten im Jahr begann oder die Partie endete. */
  quarters: number;
  revenue: number;
  profit: number;
  units: number;
  /** Käufer, die leer ausgingen. */
  missed: number;
  share: number;
  cash: number;
  value: number;
  rank: number;
  firms: number;
  /** Die stärkste andere Firma. */
  topRival: { id: string; value: number } | null;
  goal: (YearGoal & { met: boolean }) | null;
  /** Verkäufe im letzten Quartal, ein Jahr davor, und was den Unterschied ausmacht (Summe geht auf). */
  unitsBefore: number;
  unitsAfter: number;
  changes: SalesChange[];
  bestDevice: { name: string; units: number } | null;
  events: YearEvent[];
  investors: GoalResult[];
}

/** Laufendes Jahr. */
interface OpenYear extends Pick<YearReport, "year" | "quarters" | "revenue" | "profit" | "units" | "missed" | "unitsBefore" | "unitsAfter" | "changes" | "events"> {
  devices: Record<string, { name: string; units: number }>;
}

/** Über die ganze Partie aufgelaufen, für den Rückblick. */
export interface ChronicleTotals {
  missedUnits: number;
  missedProfit: number;
  storage: number;
  interest: number;
  projectCost: number;
  projectGain: number;
  investorGain: number;
}

export interface Chronicle {
  /** Seit wann mitgeschrieben wird; ältere Spielstände beginnen mitten in der Partie. */
  since: { year: number; quarter: number };
  goal: YearGoal | null;
  open: OpenYear | null;
  reports: YearReport[];
  totals: ChronicleTotals;
}

type State = Pick<GameState, "year" | "quarter" | "company" | "competitors" | "loans" | "vcRounds" | "models" | "profitHistory" | "chronicle">;

const ranked = (g: State): RankedCompany[] => valueRanking(g, g.competitors ?? []);
const rankOf = (list: RankedCompany[]) => list.findIndex(r => r.id === PLAYER_ID) + 1;

function goalFrom(list: RankedCompany[], year: number): YearGoal | null {
  const rank = rankOf(list), rival = list[rank === 1 ? 1 : rank - 2];
  if (year > LAST_YEAR || !rival || rival.bankrupt) return null;
  return { year, rival: rival.id, defend: rank === 1 };
}

/** Das Ziel des laufenden Jahres; vor der ersten Runde ergibt es sich aus der Rangliste. */
export const yearGoal = (g: State): YearGoal | null => g.chronicle ? g.chronicle.goal : goalFrom(ranked(g), g.year);

/** Vorsprung (positiv) oder Rückstand auf die Firma, um die es im Jahresziel geht. */
export function goalLead(g: State, goal: YearGoal): number {
  const list = ranked(g);
  return list.find(r => r.id === PLAYER_ID)!.value - (list.find(r => r.id === goal.rival)?.value ?? 0);
}

const met = (list: RankedCompany[], goal: YearGoal): boolean =>
  goal.defend ? rankOf(list) === 1 : rankOf(list) <= list.findIndex(r => r.id === goal.rival);

const keyOf = (c: SalesChange) => c.rival ?? c.cause;

function addChanges(sum: SalesChange[], more: SalesChange[]): SalesChange[] {
  const out = new Map(sum.map(c => [keyOf(c), c]));
  for (const c of more) out.set(keyOf(c), { ...c, units: c.units + (out.get(keyOf(c))?.units ?? 0) });
  return [...out.values()].filter(c => c.units !== 0).sort((a, b) => Math.abs(b.units) - Math.abs(a.units));
}

/** Was Projekte und Investoren in diesem Quartal eingebracht haben. */
function helpGains(before: State & { megaProjects?: GameState["megaProjects"] }, turn: QuarterTurnResult): { projects: number; investors: number } {
  const results: any[] = turn.quarterResults.modelResults;
  const snapshot = turn.updatedGameState.marketSnapshot;
  const bonus = projectBonus(before.megaProjects), help = investorHelp(before.vcRounds);
  const adminShare = EconomyModel.ADMIN_SHARE * help.admin;
  const shipping = EconomyModel.shippingCost(before.year);
  /** Deckungsbeitrag, wenn die eigenen Geräte ohne diesen Zugkraft-Faktor am Markt gestanden hätten. */
  const without = (pull: number): number => {
    if (pull === 1 || !snapshot) return 0;
    const market = resolveMarket({
      ...snapshot, firms: snapshot.firms.map((f: any) => f.id === PLAYER_ID ? { ...f, pull: (f.pull ?? 1) / pull } : f),
    });
    return results.reduce((s, r) => {
      const u = market.units[PLAYER_ID][r.modelId];
      const units = u ? u.gamer + u.business + u.workstation : r.unitsSold;
      return s + (r.unitsSold - units) * (r.price * (1 - adminShare) - r.productionCost - shipping);
    }, 0);
  };
  const production = results.reduce((s, r) => s + r.produced * r.productionCost, 0);
  const saved = (parts: number) => production * (1 / parts - 1);
  return {
    projects: without(bonus.pull) + saved(bonus.parts) + turn.quarterResults.licenseIncome,
    investors: without(help.pull) + saved(help.parts)
      + turn.quarterResults.totalRevenue * EconomyModel.ADMIN_SHARE * (1 - help.admin),
  };
}

function eventsOf(before: State & Partial<GameState>, turn: QuarterTurnResult): YearEvent[] {
  const { year, quarter } = before, after = turn.updatedGameState as GameState;
  const events: YearEvent[] = [];
  for (const r of accepted(after.vcRounds)) {
    if (r.game_year === year && r.game_quarter === quarter) events.push({ kind: "investor", quarter, investor: investorOf(r), amount: r.cash_received ?? 0 });
  }
  for (const l of after.loans ?? []) {
    if (l.taken_year === year && l.taken_quarter === quarter) events.push({ kind: "loan", quarter, amount: l.principal });
  }
  for (const m of after.models) {
    if (m.status === "released" && before.models.find(x => x.id === m.id)?.status !== "released") events.push({ kind: "device", quarter, name: m.name });
  }
  for (const [id, s] of Object.entries(after.megaProjects ?? {}) as [MegaProjectId, NonNullable<GameState["megaProjects"]>[MegaProjectId]][]) {
    if (s!.status === "building" && s!.quartersDone === 1) events.push({ kind: "project", quarter, project: id, level: (s!.level ?? 0) + 1 });
    if (s!.status === "done" && before.megaProjects?.[id]?.status === "building") events.push({ kind: "projectDone", quarter, project: id, level: s!.level ?? 1 });
  }
  if ((after.capacity?.lines ?? 0) > (before.capacity?.lines ?? 0)) events.push({ kind: "line", quarter });
  for (const c of turn.updatedCompetitors) {
    if (c.status === "bankrupt" && before.competitors?.find(x => x.id === c.id)?.status !== "bankrupt") events.push({ kind: "rivalGone", quarter, rival: c.id });
  }
  return events;
}

const NO_TOTALS: ChronicleTotals = { missedUnits: 0, missedProfit: 0, storage: 0, interest: 0, projectCost: 0, projectGain: 0, investorGain: 0 };

/**
 * Schreibt ein abgeschlossenes Quartal mit. `before` ist der Stand vor der Runde,
 * `analysis` ihre Auswertung. Nach dem vierten Quartal und am Spielende entsteht
 * der Jahresbericht.
 */
export function recordQuarter(before: GameState, turn: QuarterTurnResult, analysis: SalesAnalysis): Chronicle {
  const { year, quarter } = before, r = turn.quarterResults;
  const after: GameState = { ...turn.updatedGameState, competitors: turn.updatedCompetitors };
  const old: Chronicle = before.chronicle ?? { since: { year, quarter }, goal: yearGoal(before), open: null, reports: [], totals: NO_TOTALS };

  // Ein alter Spielstand ohne Marktbild hat keinen Vergleich: Dann beginnt die Rechnung heute.
  const first = !analysis.changes;
  const compared = !first || !(before.unitHistory ?? []).some(u => u > 0);
  const base = compared ? analysis.before : analysis.after;
  const changes: SalesChange[] = analysis.changes ?? (compared && analysis.after > 0 ? [{ cause: "lineup", units: analysis.after }] : []);

  const open: OpenYear = old.open?.year === year ? old.open : {
    year, quarters: 0, revenue: 0, profit: 0, units: 0, missed: 0, unitsBefore: base, unitsAfter: base, changes: [], events: [], devices: {},
  };
  const devices = { ...open.devices };
  let missed = 0, missedProfit = 0;
  for (const m of r.modelResults) {
    devices[m.modelId] = { name: m.modelName, units: (devices[m.modelId]?.units ?? 0) + m.unitsSold };
    missed += m.missed;
    missedProfit += m.missed * Math.max(0, m.price * (1 - EconomyModel.ADMIN_SHARE) - m.productionCost - EconomyModel.shippingCost(year));
  }
  const gains = helpGains(before, turn);
  const totals: ChronicleTotals = {
    missedUnits: old.totals.missedUnits + missed,
    missedProfit: Math.round(old.totals.missedProfit + missedProfit),
    storage: old.totals.storage + r.expenses.storage,
    interest: Math.round(old.totals.interest + r.loanInfo.interest + r.expenses.creditInterest + r.expenses.overdraftInterest),
    projectCost: old.totals.projectCost + r.expenses.megaProjects,
    projectGain: Math.round(old.totals.projectGain + gains.projects),
    investorGain: Math.round(old.totals.investorGain + gains.investors),
  };
  const now: OpenYear = {
    year, quarters: open.quarters + 1, revenue: open.revenue + r.totalRevenue, profit: open.profit + (after.profitHistory?.at(-1) ?? 0),
    units: open.units + r.totalUnitsSold, missed: open.missed + missed,
    unitsBefore: open.unitsBefore, unitsAfter: analysis.after, changes: addChanges(open.changes, changes),
    events: [...open.events, ...eventsOf(before, turn)], devices,
  };
  if (quarter < 4 && !turn.gameEndCondition?.isGameEnded) return { ...old, open: now, totals };

  const list = ranked(after), top = list.find(c => c.id !== PLAYER_ID && !c.bankrupt);
  const { devices: sold, ...rest } = now;
  const best = Object.values(sold).filter(d => d.units > 0).sort((a, b) => b.units - a.units)[0];
  const report: YearReport = {
    ...rest,
    share: trailingShares(after.unitHistory ?? [], after.rivalUnitHistory ?? {}, now.quarters).player,
    cash: after.company.cash, value: playerValue(after).total, rank: rankOf(list), firms: list.length,
    topRival: top ? { id: top.id, value: top.value } : null,
    goal: old.goal && { ...old.goal, met: !r.bankruptcy && met(list, old.goal) },
    bestDevice: best ?? null, investors: r.investorGoals ?? [],
  };
  return { ...old, open: null, totals, reports: [...old.reports, report], goal: goalFrom(list, year + 1) };
}

// ---------------------------------------------------------------------------
// Rückblick am Spielende
// ---------------------------------------------------------------------------

export type ReviewKind = "bestDevice" | "worstDevice" | "soldOut" | "storage" | "projects" | "investors" | "interest";
export interface ReviewItem {
  kind: ReviewKind;
  /** Wirkung in Dollar über die ganze Partie; negativ: hat gekostet. */
  amount: number;
  name?: string;
  units?: number;
  /** Zwei Seiten der Rechnung: bekommen und bezahlt. */
  got?: number;
  paid?: number;
}

/** Woraus der Abstand zur anderen Firma besteht. Negativ: Die andere Firma ist voraus. */
export interface GapPart {
  part: "cash" | "stock" | "profit" | "investors";
  own: number;
  other: number;
}

export interface Review {
  since: Chronicle["since"] | null;
  items: ReviewItem[];
  /** Vergleich mit der Siegerfirma oder, nach einem Sieg, mit der zweiten. */
  rival: { id: string; value: number; parts: GapPart[] } | null;
  /** Das Jahr mit dem größten Sprung in der Rangliste. */
  turningPoint: { year: number; from: number; to: number; cause: SalesChange | null } | null;
}

/** Kleiner als dieser Anteil am Firmenwert (oder 20.000 $) prägt nichts. */
const NOTABLE_SHARE = 0.005;
const NOTABLE_MIN = 20_000;

const splitValue = (v: CompanyValue) => ({
  cash: v.cash - v.debt, stock: v.stock, profit: v.profitValue, investors: v.total - (v.cash - v.debt + v.stock + v.profitValue),
});

export function reviewGame(g: State): Review {
  const mine = playerValue(g), own = splitValue(mine), list = ranked(g);
  const items: ReviewItem[] = [];
  const devices = g.models.filter(m => (m.unitsSold ?? 0) > 0 || m.status === "released").map(m => ({
    name: m.name, units: m.unitsSold ?? 0,
    // Was ein Gerät nach Herstellung, Verwaltung und Entwicklung übrig ließ.
    amount: Math.round((m.lifetimeProfit ?? 0) - (m.lifetimeRevenue ?? 0) * EconomyModel.ADMIN_SHARE - (m.developmentCost ?? 0)),
  })).sort((a, b) => b.amount - a.amount);
  if (devices[0]?.amount > 0) items.push({ kind: "bestDevice", ...devices[0] });
  const worst = devices.at(-1);
  if (worst && worst.amount < 0) items.push({ kind: "worstDevice", ...worst });

  const t = g.chronicle?.totals;
  if (t) {
    items.push({ kind: "soldOut", amount: -t.missedProfit, units: t.missedUnits });
    items.push({ kind: "storage", amount: -t.storage });
    items.push({ kind: "interest", amount: -t.interest });
    if (t.projectCost > 0) items.push({ kind: "projects", amount: t.projectGain - t.projectCost, got: t.projectGain, paid: t.projectCost });
  }
  const rounds = accepted(g.vcRounds);
  if (rounds.length > 0) {
    const got = rounds.reduce((s, r) => s + (r.cash_received ?? 0), 0) + (t?.investorGain ?? 0);
    const paid = -own.investors + rounds.reduce((s, r) => s + (r.buyback_paid ?? 0), 0);
    items.push({ kind: "investors", amount: Math.round(got - paid), got: Math.round(got), paid: Math.round(paid) });
  }
  const notable = Math.max(NOTABLE_MIN, Math.abs(mine.total) * NOTABLE_SHARE);

  const other = list.find(c => c.id !== PLAYER_ID && !c.bankrupt);
  const firm: Competitor | undefined = other && g.competitors?.find(c => c.id === other.id);
  const theirs = firm && splitValue(companyValue({ cash: firm.cash ?? 0, stock: clearanceValue(firm.models), profitHistory: firm.profitHistory }));

  const reports = g.chronicle?.reports ?? [];
  const jumps = reports.slice(1).map((r, i) => ({
    year: r.year, from: reports[i].rank, to: r.rank,
    // Die Ursache muss zur Richtung passen: Wer aufsteigt, tat es nicht wegen eines Rückgangs.
    cause: r.changes.find(c => (c.units > 0) === (r.rank < reports[i].rank)) ?? null,
  })).filter(j => j.from !== j.to).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));

  return {
    since: g.chronicle?.since ?? null,
    items: items.filter(i => Math.abs(i.amount) >= notable).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)),
    rival: other && theirs ? {
      id: other.id, value: other.value,
      parts: (["cash", "stock", "profit", "investors"] as const).map(part => ({ part, own: own[part], other: theirs[part] }))
        .filter(p => p.own !== 0 || p.other !== 0),
    } : null,
    turningPoint: jumps[0] ?? null,
  };
}
