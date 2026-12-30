// ============================================================================
// Supply — was Bauteile kosten und wie viele es gibt.
//
//   Tagespreis: Der Listenpreis der Teile mal ein Index, der jedes Quartal
//   schwankt. In einem Engpass steigt er, und die Lieferanten teilen zu.
//   Liefervertrag: ein Jahr lang fester Index und garantierte Menge. Wer weniger
//   baut als vereinbart, bezahlt die Teile trotzdem zur Hälfte.
//
// Dieselben Regeln für den Spieler und alle Rivalen. Reine Funktionen.
// ============================================================================

import { getActiveCrises, type DifficultyProfile } from "@/lib/game/Difficulty";
import { quarterRng } from "@/lib/game/rng";

export const CONTRACT_QUARTERS = 4;
/** Kleinste Vertragsmenge je Quartal. */
export const MIN_CONTRACT = 100;
/** So viele Teile bekommt jede Firma auch im Engpass, und so viel darf ein Neuling vereinbaren. */
export const SMALL_SERIES = 500;
/** Aufschlag des Lieferanten für die Preisgarantie. */
const PREMIUM = 0.02;
/** Anteil der heutigen (oder schon angekündigten) Preisabweichung, der in den Festpreis eingeht. */
const PASS_THROUGH = 0.3;
/** Nicht abgenommene Teile kosten diesen Anteil ihres Festpreises. */
export const SHORTFALL_RATE = 0.5;
/** Größte gewöhnliche Schwankung des Tagespreises. */
const SWING = 0.15;
/** Bis zu diesem Festpreis ist ein Vertrag auch ohne Engpass günstig. */
const GOOD_OFFER = 1;

export interface SupplyContract {
  /** Geräte je Quartal, für die der Lieferant Teile garantiert und die abzunehmen sind. */
  units: number;
  /** Fester Preisindex (1 = Listenpreis). */
  index: number;
  /** Teile je Gerät zum Listenpreis bei Vertragsschluss; danach richtet sich die Mindestzahlung. */
  material: number;
  /** Quartale einschließlich des laufenden. */
  quartersLeft: number;
}

export interface PartsMarket {
  /** Tagespreis (1 = Listenpreis). */
  index: number;
  /** Im Engpass: Anteil des Vorjahresbedarfs, den die Lieferanten zuteilen (1 = beliebig viel). */
  share: number;
  /** Angekündigter Engpass: Faktor, um den der Tagespreis nächstes Quartal steigt; sonst null. */
  warning: number | null;
}

/** Schwankung um den Listenpreis: Mittel dreier Quartale, damit Preise nicht springen. */
function swing(year: number, quarter: number, salt?: string | null): number {
  let sum = 0;
  for (let back = 0; back < 3; back++) {
    const i = year * 4 + quarter - 1 - back;
    sum += quarterRng("parts", Math.floor(i / 4), i % 4 + 1, salt)() * 2 - 1;
  }
  return 1 + SWING * sum / 3;
}

export function partsMarket(
  profile: DifficultyProfile, year: number, quarter: number, salt?: string | null, world = 1,
): PartsMarket {
  const now = getActiveCrises(profile, year, quarter);
  const next = quarter === 4 ? getActiveCrises(profile, year + 1, 1) : getActiveCrises(profile, year, quarter + 1);
  const rise = next.bomMultiplier / now.bomMultiplier;
  return { index: world * now.bomMultiplier * swing(year, quarter, salt), share: now.supplyShare, warning: rise > 1.01 ? rise : null };
}

/** Tagespreis, mit dem im nächsten Quartal zu rechnen ist. */
export const expectedIndex = (m: PartsMarket): number => m.index * (m.warning ?? 1);

/** Festpreis, zu dem der Lieferant heute abschließt. */
export const offerIndex = (m: PartsMarket): number =>
  Math.round((1 + PREMIUM + PASS_THROUGH * (expectedIndex(m) - 1)) * 1000) / 1000;

export type ContractAdvice = "shortage_ahead" | "cheap_parts";
/** Warum ein Vertrag gerade günstig ist; null: Es spricht nichts Besonderes dafür. */
export const contractAdvice = (m: PartsMarket): ContractAdvice | null =>
  m.warning !== null ? "shortage_ahead" : offerIndex(m) <= GOOD_OFFER ? "cheap_parts" : null;

const lastYear = (unitHistory: number[]) => unitHistory.slice(-4);

const average = (values: number[]) => values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;

/** Größte Vertragsmenge: so viele Geräte wie im besten Quartal des letzten Jahres. */
export const contractLimit = (unitHistory: number[]): number => Math.max(SMALL_SERIES, ...lastYear(unitHistory));
/**
 * Empfohlene Menge, 0 ohne Verkäufe: etwas weniger als im schwächsten Verkaufsquartal
 * des letzten Jahres. Droht ein Engpass, ist Knappheit teurer als ein Rest: dann mehr.
 */
export function recommendContract(unitHistory: number[], m: PartsMarket): number {
  const sold = lastYear(unitHistory).filter(u => u > 0);
  const safe = sold.length ? Math.min(...sold) * 0.9 : 0;
  const units = Math.floor(m.warning !== null ? Math.max(safe, average(sold) * 0.7) : safe);
  return units >= MIN_CONTRACT ? units : 0;
}
export const clampContract = (units: number, unitHistory: number[]): number =>
  Math.round(Math.min(contractLimit(unitHistory), Math.max(MIN_CONTRACT, units)));

/** Ein neuer Vertrag beginnt, sobald der alte ausgelaufen ist. */
export const canSign = (c: SupplyContract | undefined): boolean => !c || c.quartersLeft <= 1;

/** Für so viele Geräte gibt es Teile. */
export function partsAvailable(c: SupplyContract | undefined, m: PartsMarket, unitHistory: number[]): number {
  if (m.share >= 1) return Infinity;
  const secured = c?.units ?? 0;
  const need = average(lastYear(unitHistory)) - secured;
  return secured + Math.max(SMALL_SERIES, Math.floor(need * m.share));
}

/** Durchschnittlicher Preisindex bei dieser Stückzahl: zuerst die Vertragsteile, dann der Tagespreis. */
export function averageIndex(c: SupplyContract | undefined, spot: number, units: number): number {
  if (!c) return spot;
  if (units <= c.units) return c.index;
  return (c.units * c.index + (units - c.units) * spot) / units;
}

/** Zahlung für vereinbarte, aber nicht gebrauchte Teile. */
export const shortfallCost = (c: SupplyContract | undefined, built: number): number =>
  c ? Math.round(Math.max(0, c.units - built) * c.material * c.index * SHORTFALL_RATE) : 0;

/** Nächstes Quartal: Der Vertrag läuft weiter, oder der neue beginnt. */
export function advanceContract(
  c: SupplyContract | undefined, signed: Omit<SupplyContract, "quartersLeft"> | null,
): SupplyContract | undefined {
  if (c && c.quartersLeft > 1) return { ...c, quartersLeft: c.quartersLeft - 1 };
  return signed ? { ...signed, quartersLeft: CONTRACT_QUARTERS } : undefined;
}
