// ============================================================================
// Investors — Geld gegen Anteile, Jahresziele und Rückkauf.
//
//   Bewertung = Firmenwert (ohne Abzug fremder Anteile) + Aussichten
//
// Das Spiel berechnet die Bewertung. Ein Gespräch mit der KI verschiebt sie nur um
// höchstens 10 %, ohne Gespräch gilt sie unverändert. Jeder Investor setzt ein
// eigenes Jahresziel; die Hauptversammlung rechnet es ab: erreicht heißt kleinerer
// Anteil und mehr Vertrauen, verfehlt größerer Anteil und weniger.
// ============================================================================

import type { Competitor } from "@/lib/game/GameMechanics";
import type { VcRound } from "@/types/financing";
import { newId } from "@/lib/game/Playthrough";
import { playerValue } from "@/lib/game/CompanyValue";
import { FINAL_RANKING_QUARTERS, trailingShares, type RivalUnitHistory } from "@/lib/game/MarketShare";
import { ACTIVE_STAKE, accepted, averageTrust, equityGivenAway, investorOf, shareholders, stakeOf, trustOf } from "@/lib/game/Shareholders";

export type InvestorId = "charles" | "veronica" | "hiroshi";
export type GoalKind = "profit" | "share" | "technology";

export const INVESTORS: { id: InvestorId; goal: GoalKind }[] = [
  { id: "charles", goal: "profit" },
  { id: "veronica", goal: "share" },
  { id: "hiroshi", goal: "technology" },
];

export interface InvestorGoal {
  kind: GoalKind;
  year: number;
  /** Gewinn in $, Marktanteil in % oder Leistung des besten Geräts. */
  target: number;
}

export interface GoalResult extends InvestorGoal {
  investor: InvestorId;
  actual: number;
  met: boolean;
  stakeBefore: number;
  stakeAfter: number;
  trust: number;
}

export const MIN_STAKE_PER_ROUND = 10;
export const MAX_STAKE_PER_ROUND = 40;
/** Mehr geben Investoren insgesamt nicht aus der Hand des Gründers. */
export const MAX_TOTAL_STAKE = 75;
/** Verhandlungsspielraum im Gespräch. */
export const NEGOTIATION = { min: 0.9, max: 1.1 };
/** Aussichten einer Firma mit mittlerem Ruf zu Beginn ($); sie schwinden bis zum Spielende. */
export const PROSPECTS = 3_000_000;
/** Unter diesem Vertrauen steigt niemand Neues ein. */
export const MIN_TRUST = 30;
/** So stark ändert ein Jahresziel den Anteil des Investors. */
export const RATCHET = 0.1;
export const TRUST_MET = 15;
export const TRUST_MISSED = 20;
const LAST_YEAR = 1992;
/** Wer einen fairen Anteil unter acht Firmen hat, muss ihn nur halten (%). */
export const FAIR_SHARE = 100 / 8;

interface InvestorState {
  year: number;
  quarter: number;
  company: Parameters<typeof playerValue>[0]["company"] & { reputation: number };
  models?: any[];
  loans?: Parameters<typeof playerValue>[0]["loans"];
  vcRounds?: VcRound[];
  profitHistory?: number[];
  unitHistory?: number[];
  rivalUnitHistory?: RivalUnitHistory;
  competitors?: Competitor[];
}

export interface Valuation {
  /** Firmenwert der ganzen Firma. */
  value: number;
  prospects: number;
  total: number;
}

export function valuation(g: InvestorState): Valuation {
  const v = playerValue(g);
  const value = Math.round(v.cash - v.debt + v.stock + v.profitValue);
  const quartersLeft = Math.max(0, (LAST_YEAR - g.year) * 4 + 5 - g.quarter);
  const prospects = Math.round(PROSPECTS * (g.company.reputation / 50) * (quartersLeft / 40));
  return { value, prospects, total: Math.max(0, value + prospects) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export const goalKindOf = (id: InvestorId): GoalKind => INVESTORS.find(i => i.id === id)!.goal;

/** Bei wem man noch nicht war: Jeder steigt höchstens einmal ein. */
export const openInvestors = (rounds: VcRound[] | undefined): InvestorId[] => {
  const used = accepted(rounds).map(investorOf);
  return INVESTORS.map(i => i.id).filter(id => !used.includes(id));
};

/** Vertrauen der bisherigen Investoren hebt oder senkt jedes neue Angebot. */
export const trustFactor = (rounds: VcRound[] | undefined): number => 0.9 + 0.2 * averageTrust(rounds) / 100;

export type PitchBlock = "nobodyLeft" | "talkedAlready" | "noTrust" | "tooMuch" | "worthless";

export function pitchBlock(g: InvestorState): PitchBlock | null {
  const rounds = g.vcRounds ?? [];
  if (openInvestors(rounds).length === 0) return "nobodyLeft";
  if (rounds.some(r => r.status !== "in_progress" && r.game_year === g.year && r.game_quarter === g.quarter)) return "talkedAlready";
  if (averageTrust(rounds) < MIN_TRUST) return "noTrust";
  if (maxOffer(rounds) < MIN_STAKE_PER_ROUND) return "tooMuch";
  if (valuation(g).total <= 0) return "worthless";
  return null;
}

export const maxOffer = (rounds: VcRound[] | undefined): number =>
  Math.max(0, Math.floor(Math.min(MAX_STAKE_PER_ROUND, MAX_TOTAL_STAKE - equityGivenAway(rounds))));

/** Das Gespräch verschiebt den Preis nur innerhalb der Spanne; eine Absage der KI heißt untere Grenze. */
export const negotiated = (answer: { accepted: boolean; negotiated_valuation_multiplier: number } | null): number => {
  if (!answer) return 1;
  const m = Number(answer.negotiated_valuation_multiplier);
  if (!answer.accepted) return NEGOTIATION.min;
  return Number.isFinite(m) ? Math.min(NEGOTIATION.max, Math.max(NEGOTIATION.min, m)) : 1;
};

/** Geld für diesen Anteil. */
export const offerCash = (g: InvestorState, pct: number, multiplier = 1): number =>
  Math.round(valuation(g).total * trustFactor(g.vcRounds) * multiplier * pct / 100);

export interface Measures {
  profit: number;
  share: number;
  technology: number;
}

/** Stand der drei Ziele über die letzten Quartale. */
export function measures(g: InvestorState, quarters = FINAL_RANKING_QUARTERS): Measures {
  return {
    profit: quarters > 0 ? (g.profitHistory ?? []).slice(-quarters).reduce((s, p) => s + p, 0) : 0,
    share: quarters > 0 ? trailingShares(g.unitHistory ?? [], g.rivalUnitHistory ?? {}, quarters).player : 0,
    technology: Math.max(0, ...(g.models ?? []).filter(m => m.status === "released").map(m => Math.round(m.performance ?? 0))),
  };
}

/** Bisheriger Stand im laufenden Jahr, zu Beginn dieses Quartals. */
export const progress = (g: InvestorState): Measures => measures(g, g.quarter - 1);

/** Das Ziel richtet sich nach dem letzten Jahr der Firma und dem Stand der Rivalen. */
export function goalFor(g: InvestorState, kind: GoalKind, year: number): InvestorGoal | null {
  if (year > LAST_YEAR) return null;
  const last = measures(g);
  const rivals = (g.competitors ?? []).filter(c => c.status !== "bankrupt").flatMap(c => c.models.map(m => m.performance ?? 0));
  const target = {
    profit: Math.round(Math.max(last.profit * 1.1, valuation(g).total * 0.05) / 10_000) * 10_000,
    share: round1(Math.max(1, last.share >= FAIR_SHARE ? FAIR_SHARE : Math.min(FAIR_SHARE, last.share * 1.1))),
    technology: Math.round(Math.max(1, ...rivals)),
  }[kind];
  return { kind, year, target };
}

/**
 * Ziel beim Einstieg: in der ersten Jahreshälfte fürs laufende Jahr, danach fürs nächste.
 * Eine Firma ohne volles Geschäftsjahr bekommt ihr erstes Ziel auf der Hauptversammlung.
 */
export const firstGoal = (g: InvestorState, investor: InvestorId): InvestorGoal | null =>
  (g.profitHistory ?? []).length < FINAL_RANKING_QUARTERS ? null
    : goalFor(g, goalKindOf(investor), g.quarter <= 2 ? g.year : g.year + 1);

/** Nimmt ein Angebot an: Geld sofort. */
export function invest<T extends InvestorState>(g: T, investor: InvestorId, pct: number, extra: Partial<VcRound> = {}): T {
  const share = Math.min(maxOffer(g.vcRounds), Math.max(MIN_STAKE_PER_ROUND, Math.round(pct)));
  if (pitchBlock(g) || !openInvestors(g.vcRounds).includes(investor)) return g;
  const multiplier = extra.negotiated_valuation_multiplier ?? 1;
  const cash = offerCash(g, share, multiplier);
  const now = new Date().toISOString();
  const round: VcRound = {
    id: newId("vc"), use_of_funds: "", vc_persona: "", feedback: null, created_at: now,
    ...extra,
    round_number: (g.vcRounds ?? []).filter(r => r.id !== extra.id).length + 1,
    investor, offered_equity_pct: share, stake_pct: share, trust: undefined,
    proposed_valuation: valuation(g).total, negotiated_valuation_multiplier: multiplier,
    accepted: true, status: "accepted", cash_received: cash,
    game_year: g.year, game_quarter: g.quarter, updated_at: now,
    goal: firstGoal(g, investor) ?? undefined,
  };
  return {
    ...g, vcRounds: [...(g.vcRounds ?? []).filter(r => r.id !== round.id), round],
    company: { ...g.company, cash: g.company.cash + cash },
  };
}

/** Rückkauf mit Aufschlag: 30 % bei keinem, 10 % bei vollem Vertrauen. */
export const buybackPremium = (r: VcRound): number => 1.3 - 0.2 * trustOf(r) / 100;
export const buybackCost = (g: InvestorState, r: VcRound, points: number): number =>
  Math.round(valuation(g).total * buybackPremium(r) * Math.min(points, stakeOf(r)) / 100);

export function buyBack<T extends InvestorState>(g: T, roundId: string, points: number): T {
  const r = shareholders(g.vcRounds).find(x => x.id === roundId);
  if (!r || points <= 0) return g;
  const cost = buybackCost(g, r, points);
  if (cost > g.company.cash) return g;
  const left = round1(stakeOf(r) - points);
  return {
    ...g, company: { ...g.company, cash: g.company.cash - cost },
    vcRounds: g.vcRounds!.map(x => x.id === roundId ? { ...x, stake_pct: left < 0.5 ? 0 : left, buyback_paid: (x.buyback_paid ?? 0) + cost } : x),
  };
}

/** Hauptversammlung nach dem letzten Quartal: Ziele abrechnen und neue setzen. `g` ist der Stand am Jahresende. */
export function annualMeeting(g: InvestorState): { vcRounds: VcRound[] | undefined; results: GoalResult[] } {
  const actual = measures(g);
  const results: GoalResult[] = [];
  let total = equityGivenAway(g.vcRounds);
  const vcRounds = g.vcRounds?.map(r => {
    if (r.status !== "accepted" || stakeOf(r) <= 0) return r;
    let next = r;
    if (r.goal && r.goal.year <= g.year) {
      const { kind } = r.goal;
      const reached = kind === "share" ? round1(actual.share) : Math.round(actual[kind]);
      const met = reached >= r.goal.target;
      const before = stakeOf(r);
      let after = round1(before * (met ? 1 - RATCHET : 1 + RATCHET));
      // Zusammen nie mehr als die Obergrenze.
      if (!met) after = Math.max(before, Math.min(after, round1(before + MAX_TOTAL_STAKE - total)));
      if (met) after = Math.max(after, Math.min(before, ACTIVE_STAKE));
      total += after - before;
      const trust = Math.max(0, Math.min(100, trustOf(r) + (met ? TRUST_MET : -TRUST_MISSED)));
      const result = { ...r.goal, investor: investorOf(r), actual: reached, met, stakeBefore: before, stakeAfter: after, trust };
      results.push(result);
      next = { ...r, stake_pct: after, trust, goal: undefined, results: [...(r.results ?? []), result] };
    }
    return next.goal || stakeOf(next) <= 0 ? next : { ...next, goal: goalFor(g, goalKindOf(investorOf(r)), g.year + 1) ?? undefined };
  });
  return { vcRounds, results };
}
