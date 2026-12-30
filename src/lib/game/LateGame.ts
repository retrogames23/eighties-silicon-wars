// ============================================================================
// LateGame — Skalierungskosten und Marktdisruptionen/Preiskriege (Großprojekte: Projects.ts).
//
// Rein deterministisch (keine RNG, kein LLM): wird identisch vom Live-Spiel
// (GameMechanics.processQuarterTurn) und vom Headless-Balance-Runner genutzt.
// Alle Texte laufen über i18n-Keys (namespace "lategame").
// ============================================================================

import { quarterIndex } from "@/lib/game/Difficulty";

export type Seg = "gamer" | "business" | "workstation";
const SEGS: Seg[] = ["gamer", "business", "workstation"];

const infl = (year: number) => Math.pow(1.03, Math.max(0, year - 1983));

// ---------------------------------------------------------------------------
// 1. Skalierungskosten
// ---------------------------------------------------------------------------

/** Wie viele Quartale ein verkauftes Gerät Garantie/Support erzeugt. */
export const WARRANTY_QUARTERS = 8;
/** Support-Budget pro Gerät der aktiven Basis für volle Abdeckung (1983er $). */
export const SUPPORT_PER_UNIT_FULL = 3;
/** Garantiekosten pro Gerät und Quartal: voll abgedeckt vs. unbetreut. */
export const WARRANTY_COST_COVERED = 1.5;
export const WARRANTY_COST_UNCOVERED = 10.5;
export const BUREAUCRACY_HEADCOUNT_FREE = 20;
export const PORTFOLIO_FREE_MODELS = 4;
export const PORTFOLIO_EXTRA_RATE = 0.08;

export interface ScaleCostInput {
  year: number;
  /** Absatz der letzten Quartale inkl. aktuellem (neueste zuletzt). */
  unitHistory: number[];
  supportBudget: number;
  employees: number;
  activeModels: number;
  /** Basis der Portfolio-Wartung (Bestandsposten), auf den der Zuschlag wirkt. */
  periodCostBase: number;
}

export interface ScaleCostResult {
  installedBase: number;
  supportCoverage: number; // 0..1
  warrantyCost: number;
  bureaucracyCost: number;
  portfolioComplexityCost: number;
  reputationDelta: number; // ≤ 0
}

export function computeScaleCosts(i: ScaleCostInput): ScaleCostResult {
  const f = infl(i.year);
  const installedBase = i.unitHistory.slice(-WARRANTY_QUARTERS).reduce((s, u) => s + Math.max(0, u), 0);
  const needed = installedBase * SUPPORT_PER_UNIT_FULL * f;
  const supportCoverage = needed <= 0 ? 1 : Math.max(0, Math.min(1, i.supportBudget / needed));
  // Unterdeckung wirkt überproportional (quadratisch).
  const gap = 1 - supportCoverage;
  const perUnit = (WARRANTY_COST_COVERED + (WARRANTY_COST_UNCOVERED - WARRANTY_COST_COVERED) * gap * gap) * f;
  const warrantyCost = Math.round(installedBase * perUnit);

  const extraHeads = Math.max(0, i.employees - BUREAUCRACY_HEADCOUNT_FREE);
  // Progressiv: Kosten je Kopf wachsen mit der Größe.
  const bureaucracyCost = Math.round(extraHeads * (2000 + extraHeads * 40) * f);

  const extraModels = Math.max(0, i.activeModels - PORTFOLIO_FREE_MODELS);
  const portfolioComplexityCost = Math.round(i.periodCostBase * PORTFOLIO_EXTRA_RATE * extraModels);

  // Bis −3 Reputation/Quartal bei massiver Unterdeckung und relevanter Basis.
  const reputationDelta = installedBase > 500 && supportCoverage < 0.5 ? -Math.round((0.5 - supportCoverage) * 6 * 10) / 10 : 0;

  return { installedBase, supportCoverage, warrantyCost, bureaucracyCost, portfolioComplexityCost, reputationDelta };
}

// ---------------------------------------------------------------------------
// 2. Disruptionen & Preiskriege
// ---------------------------------------------------------------------------

export interface Disruption {
  id: "macintosh" | "sixteenBit" | "ps2vga" | "multimedia";
  year: number;
  quarter: number;
  segment: Seg;
  /** Zusätzliche Zugkraft des Marktführers in diesem Segment, abklingend. */
  pull: number;
  durationQ: number;
}

export const DISRUPTIONS: Disruption[] = [
  { id: "macintosh", year: 1984, quarter: 1, segment: "workstation", pull: 0.5, durationQ: 4 },
  { id: "sixteenBit", year: 1985, quarter: 3, segment: "gamer", pull: 0.5, durationQ: 5 },
  { id: "ps2vga", year: 1987, quarter: 2, segment: "business", pull: 0.4, durationQ: 4 },
  { id: "multimedia", year: 1990, quarter: 2, segment: "gamer", pull: 0.4, durationQ: 4 },
];

/** Ab diesem Spieler-Anteil (am Gesamtmarkt, %) startet ein Preiskrieg. */
export const PRICE_WAR_SHARE_THRESHOLD = 35;
/** So weit senkt der Marktführer im Preiskrieg seine Preise. */
export const PRICE_WAR_CUT = 0.25;
export const PRICE_WAR_DURATION_Q = 3;

export interface PriceWar {
  firmId: string;
  segment: Seg;
  startIdx: number;
  endIdx: number;
}

export const SEG_LEADER: Record<Seg, string> = { gamer: "commodore", business: "ibm", workstation: "apple" };

export function activePriceWars(priceWars: PriceWar[], year: number, quarter: number): PriceWar[] {
  const now = quarterIndex(year, quarter);
  return priceWars.filter(w => now >= w.startIdx && now <= w.endIdx);
}

export function activeDisruptions(year: number, quarter: number): Disruption["id"][] {
  const now = quarterIndex(year, quarter);
  return DISRUPTIONS
    .filter(d => { const age = now - quarterIndex(d.year, d.quarter); return age >= 0 && age < d.durationQ; })
    .map(d => d.id);
}

/**
 * Prüft nach dem Quartal, ob ein neuer Preiskrieg startet: Spieler dominiert
 * ein Segment (größter Absatz-Anteil) und hat Marktanteil ≥ Schwelle. Startet
 * mit einem Quartal Vorwarnung.
 */
export function maybeStartPriceWar(
  year: number,
  quarter: number,
  rivalsFightBack: boolean,
  playerShare: number,
  segmentUnits: Record<Seg, number>,
  existing: PriceWar[],
  /** Stärkster Rivale je Zielgruppe; ohne ihn gibt es keinen Preiskrieg. */
  leaders: Partial<Record<Seg, string>> = SEG_LEADER,
): PriceWar | null {
  if (!rivalsFightBack || playerShare < PRICE_WAR_SHARE_THRESHOLD) return null;
  const now = quarterIndex(year, quarter);
  // Cooldown: höchstens ein Preiskrieg alle 6 Quartale.
  if (existing.some(w => now - w.startIdx < 6)) return null;
  const seg = SEGS.reduce((a, b) => (segmentUnits[b] > segmentUnits[a] ? b : a), "gamer" as Seg);
  const firmId = leaders[seg];
  if (segmentUnits[seg] <= 0 || !firmId) return null;
  return { firmId, segment: seg, startIdx: now + 2, endIdx: now + 1 + PRICE_WAR_DURATION_Q };
}

export interface ThreatWarning {
  kind: "disruption" | "priceWar";
  id: string;
  segment: Seg;
  firmId?: string;
  quartersAhead: number;
}

/** Warnungen für die nächsten 1–2 Quartale (für den Berater). */
export function upcomingThreats(year: number, quarter: number, rivalsFightBack: boolean, priceWars: PriceWar[]): ThreatWarning[] {
  if (!rivalsFightBack) return [];
  const now = quarterIndex(year, quarter);
  const out: ThreatWarning[] = [];
  for (const d of DISRUPTIONS) {
    const ahead = quarterIndex(d.year, d.quarter) - now;
    if (ahead >= 1 && ahead <= 2) out.push({ kind: "disruption", id: d.id, segment: d.segment, quartersAhead: ahead });
  }
  for (const w of priceWars) {
    const ahead = w.startIdx - now;
    if (ahead >= 1 && ahead <= 2) out.push({ kind: "priceWar", id: w.firmId, segment: w.segment, firmId: w.firmId, quartersAhead: ahead });
  }
  return out;
}
