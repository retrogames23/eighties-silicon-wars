// ============================================================================
// Market — ein gemeinsamer Markt für alle Firmen.
//
// Jede Käuferin und jeder Käufer wählt zwischen allen Geräten, die sie kennen,
// und "nichts kaufen". Spieler und Rivalen stehen mit denselben Regeln im
// selben Topf: Was der eine gewinnt, verliert der andere oder der Nichtkauf.
//
//   1. Nutzen eines Geräts = Technik − Preis + Alter + Ruf (utility)
//   2. Geräte derselben Firma teilen sich deren Käufer (kein Vorteil durch Kopien)
//   3. Bekanntheit entscheidet, wie viele die Firma überhaupt in Betracht ziehen
//
// Reine Funktionen: gleiche Eingaben, gleiches Ergebnis.
// ============================================================================

import { EconomyModel } from "@/components/EconomyModel";
import { getParadigmSegmentSizeMultiplier } from "@/lib/game/ParadigmEvents";
import { hashSeed, mulberry32 } from "@/lib/game/rng";

export type MarketSegment = "gamer" | "business" | "workstation";
export const MARKET_SEGMENTS: MarketSegment[] = ["gamer", "business", "workstation"];

export const PLAYER_ID = "player";

/** Bauteile und Erscheinungsdatum — mehr weiß der Markt nicht über ein Gerät. */
export interface MarketDevice {
  cpu: string;
  gpu?: string;
  ram: string;
  sound?: string;
  accessories?: string[];
  price: number;
  releaseYear: number;
  releaseQuarter: number;
}

export interface MarketFirm {
  id: string;
  /** Anteil der Käufer, die die Firma kennen (0..1). */
  awareness: number;
  /** Ruf je Zielgruppe (0..100, 50 = neutral). */
  reputation: Record<MarketSegment, number>;
  /** Zugkraft-Faktor aus Großprojekten oder Neuheiten (1 = neutral). */
  pull?: number;
  devices: { id: string; device: MarketDevice }[];
}

/**
 * Drei Käufertypen je Zielgruppe. Sparsame achten auf den Preis, Anspruchsvolle
 * auf Technik — dadurch haben billige UND teure Geräte ihren Platz, ohne feste
 * Obergrenzen je Preisklasse.
 */
const BUYER_TYPES = [
  { share: 0.5, budget: 0.5, quality: 3 },
  { share: 0.35, budget: 1.0, quality: 5 },
  { share: 0.15, budget: 2.2, quality: 8 },
] as const;

/** Technik-Wert (0..100), ab dem ein Gerät mehr überzeugt als stört. */
const NEUTRAL_APPEAL = 60;
const PRICE_WEIGHT = 2.8;
/** Wie viel ein ordentliches Gerät bieten muss, damit jemand überhaupt kauft. */
const RELUCTANCE = 0.6;
const REPUTATION_WEIGHT = 1.2;
/** Verwandtschaft der Geräte einer Firma: 1 = unabhängig, 0 = völlig austauschbar. */
const SIBLING_INDEPENDENCE = 0.25;
/** Profis misstrauen Geräten unter diesem Anteil des üblichen Höchstpreises. */
const PRO_TRUST_PRICE = 0.2;
/** Zufällige Schwankung je Firma, Zielgruppe und Quartal. */
const NOISE = 0.1;

/** Käufer, die in diesem Quartal ein Gerät suchen (ohne Konjunktur). */
export function baseBuyers(segment: MarketSegment, year: number, quarter: number): number {
  const y = year - 1983;
  const size = segment === "gamer" ? 90_000 + y * 9_000
    : segment === "business" ? 30_000 + y * 3_000
    : year >= 1987 ? 4_000 + (year - 1987) * 1_500 : 0;
  return size * getParadigmSegmentSizeMultiplier(segment, year, quarter)
    * EconomyModel.getSeasonalityFactor(quarter);
}

/** Nutzen ohne Preis und Käufertyp: Alter und Vertrauen. */
function commonUtility(d: MarketDevice, segment: MarketSegment, reputation: number, year: number, quarter: number): number {
  const age = EconomyModel.calculateObsolescenceFactor(d.releaseYear, d.releaseQuarter, year, quarter);
  let u = Math.log(age) + ((reputation - 50) / 100) * REPUTATION_WEIGHT;
  if (segment !== "gamer") {
    const trustPrice = EconomyModel.getSegmentMaxPrice(segment, year, quarter) * PRO_TRUST_PRICE;
    if (d.price < trustPrice) u -= 1 - d.price / trustPrice;
  }
  return u;
}

/** Nutzen je Käufertyp. 0 entspricht "nichts kaufen". */
function utilities(d: MarketDevice, segment: MarketSegment, reputation: number, year: number, quarter: number): number[] {
  const appeal = EconomyModel.calculateSegmentAppeal(d, segment, year, quarter);
  const maxPrice = EconomyModel.getSegmentMaxPrice(segment, year, quarter);
  const common = commonUtility(d, segment, reputation, year, quarter);
  return BUYER_TYPES.map(t =>
    common + t.quality * ((appeal - NEUTRAL_APPEAL) / 50) - PRICE_WEIGHT * (d.price / (maxPrice * t.budget)) - RELUCTANCE);
}

/**
 * Anteil (0..1) der Zielgruppe, der das Gerät kaufen würde, wenn es das einzige
 * am Markt wäre und alle es kennen. Für die Vorschau in der Werkbank.
 */
export function soloInterest(d: MarketDevice, segment: MarketSegment, year: number, quarter: number, reputation = 50): number {
  return utilities(d, segment, reputation, year, quarter)
    .reduce((sum, u, i) => sum + BUYER_TYPES[i].share / (1 + Math.exp(-u)), 0);
}

export interface MarketInput {
  year: number;
  quarter: number;
  firms: MarketFirm[];
  /** Konjunktur und Ereignisse je Zielgruppe (1 = normal). */
  demand: Record<MarketSegment, number>;
  seed: number;
  /** Quartal, dessen Käuferzahl gilt. Nur für die Ursachen-Rechnung, sonst year/quarter. */
  buyersAt?: { year: number; quarter: number };
  /** Ersetzt den Zufall je Firma. Nur für die Prognose. */
  luck?: (firmId: string) => number;
}

/** Der Zufall verschiebt die Zugkraft einer Firma höchstens um diesen Anteil. */
export const LUCK_RANGE = NOISE;

export interface MarketResult {
  /** Verkaufte Geräte je Firma, Gerät und Zielgruppe. */
  units: Record<string, Record<string, Record<MarketSegment, number>>>;
  /** Kaufinteressierte je Zielgruppe. */
  buyers: Record<MarketSegment, number>;
  /** Davon ohne Kauf. */
  undecided: Record<MarketSegment, number>;
}

/**
 * Kaufanteil je Firma. Käufer vergleichen nur Firmen, die sie kennen; gerechnet
 * wird über alle Kombinationen bekannter Firmen. Eine Firma verkauft deshalb nie
 * an mehr Leute, als sie kennen.
 */
function choiceShares(pull: number[], awareness: number[]): number[] {
  const { probability, total } = knownSets(pull, awareness);
  const shares = pull.map(() => 0);
  for (let known = 1; known < total.length; known++) {
    const perPull = probability[known] / total[known];
    for (let i = 0, rest = known; rest; i++, rest >>= 1) if (rest & 1) shares[i] += perPull * pull[i];
  }
  return shares;
}

/** Je Kombination bekannter Firmen (Bitmuster): Wahrscheinlichkeit und Gesamtzugkraft inklusive Nichtkauf. */
function knownSets(pull: number[], awareness: number[]): { probability: Float64Array; total: Float64Array } {
  const size = 1 << pull.length;
  const probability = new Float64Array(size);
  const total = new Float64Array(size);
  probability[0] = 1;
  total[0] = 1; // "nichts kaufen"
  for (let i = 0; i < pull.length; i++) {
    for (let set = 0, bit = 1 << i; set < bit; set++) {
      probability[set | bit] = probability[set] * awareness[i];
      probability[set] *= 1 - awareness[i];
      total[set | bit] = total[set] + pull[i];
    }
  }
  return { probability, total };
}

const reachOf = (f: MarketFirm) => Math.max(0, Math.min(1, f.awareness));

/** Zugkraft einer Firma auf einen Käufertyp und deren Aufteilung auf ihre Geräte. */
function firmPull(utility: number[][], type: number, factor: number): { parts: number[]; sum: number; pull: number } {
  const parts = utility.map(u => Math.exp(u[type] / SIBLING_INDEPENDENCE));
  const sum = parts.reduce((s, p) => s + p, 0);
  return { parts, sum, pull: sum > 0 ? Math.pow(sum, SIBLING_INDEPENDENCE) * factor : 0 };
}

const buyersIn = ({ year, quarter, buyersAt, demand }: MarketInput, segment: MarketSegment): number =>
  Math.round(baseBuyers(segment, buyersAt?.year ?? year, buyersAt?.quarter ?? quarter) * Math.max(0, demand[segment]));

/** Angebote einer Zielgruppe: Nutzen je Gerät und Zugkraft je Käufertyp. */
function offersIn({ year, quarter, firms, seed, luck }: MarketInput, segment: MarketSegment) {
  return firms.filter(f => f.devices.length > 0).map(f => {
    // Eigener Zufall je Firma: Ein neuer Rivale verschiebt nicht die Würfe der anderen.
    const factor = luck?.(f.id) ?? 1 - NOISE + 2 * NOISE * mulberry32(hashSeed(`${seed}|${f.id}|${segment}`))();
    const utility = f.devices.map(d => utilities(d.device, segment, f.reputation[segment], year, quarter));
    return { firm: f, pulls: BUYER_TYPES.map((_, t) => firmPull(utility, t, (f.pull ?? 1) * factor)) };
  });
}

export function resolveMarket(input: MarketInput): MarketResult {
  const { firms } = input;
  const zero = (): Record<MarketSegment, number> => ({ gamer: 0, business: 0, workstation: 0 });
  const units: MarketResult["units"] = {};
  for (const f of firms) units[f.id] = Object.fromEntries(f.devices.map(d => [d.id, zero()]));
  const buyers = zero();
  const undecided = zero();

  for (const segment of MARKET_SEGMENTS) {
    buyers[segment] = buyersIn(input, segment);
    undecided[segment] = buyers[segment];
    if (buyers[segment] === 0) continue;

    const offers = offersIn(input, segment);
    const sold = offers.map(o => o.firm.devices.map(() => 0));

    BUYER_TYPES.forEach((type, t) => {
      const nested = offers.map(o => o.pulls[t]);
      const share = choiceShares(nested.map(n => n.pull), offers.map(o => reachOf(o.firm)));
      nested.forEach((n, i) => {
        if (n.sum <= 0) return;
        const firmUnits = buyers[segment] * type.share * share[i];
        n.parts.forEach((p, k) => { sold[i][k] += firmUnits * (p / n.sum); });
      });
    });

    offers.forEach((o, i) => o.firm.devices.forEach((d, k) => {
      const n = Math.floor(sold[i][k]);
      units[o.firm.id][d.id][segment] = n;
      undecided[segment] -= n;
    }));
  }
  return { units, buyers, undecided };
}

export interface CustomerFlow {
  buyers: number;
  /** Kennen die Firma nicht. */
  unaware: number;
  /** Kennen die Firma, kaufen aber gar nichts. */
  nothing: number;
  /** Kennen die Firma und kaufen bei ihr. */
  own: number;
  /** Kennen die Firma und kaufen woanders, je Firma. */
  others: Record<string, number>;
}

/** Wohin die Käufer einer Zielgruppe gehen, aus Sicht einer Firma. Dieselbe Rechnung wie der Verkauf. */
export function customerFlow(input: MarketInput, firmId: string, segment: MarketSegment): CustomerFlow {
  const buyers = buyersIn(input, segment);
  const offers = offersIn(input, segment);
  const own = offers.findIndex(o => o.firm.id === firmId);
  const reach = reachOf(input.firms.find(f => f.id === firmId)!);
  const sold = offers.map(() => 0);
  if (own >= 0 && buyers > 0) BUYER_TYPES.forEach((type, t) => {
    const pulls = offers.map(o => o.pulls[t].pull);
    const { probability, total } = knownSets(pulls, offers.map(o => reachOf(o.firm)));
    for (let set = 0; set < total.length; set++) {
      if (!(set >> own & 1)) continue;
      const perPull = buyers * type.share * probability[set] / total[set];
      for (let i = 0; i < pulls.length; i++) if (set >> i & 1) sold[i] += perPull * pulls[i];
    }
  });
  const others: Record<string, number> = {};
  offers.forEach((o, i) => { if (i !== own) others[o.firm.id] = Math.round(sold[i]); });
  const mine = own >= 0 ? Math.floor(sold[own]) : 0;
  const unaware = Math.round(buyers * (1 - reach));
  return {
    buyers, unaware, own: mine, others,
    nothing: Math.max(0, buyers - unaware - mine - Object.values(others).reduce((s, n) => s + n, 0)),
  };
}

/**
 * Was eine Firma mit anderen Geräten verkaufen würde, wenn alle übrigen
 * stillhalten: dieselbe Rechnung wie resolveMarket ohne Zufall und bei normaler
 * Konjunktur, aber viele Varianten nacheinander schnell. Ergebnis je Gerät.
 */
export function previewSales(
  { year, quarter, firms }: Pick<MarketInput, "year" | "quarter" | "firms">, firmId: string,
): (devices: MarketFirm["devices"]) => Record<string, number> {
  const own = firms.find(f => f.id === firmId)!;
  const others = firms.filter(f => f.id !== firmId && f.devices.length > 0);
  const reach = others.map(reachOf);
  const segments = MARKET_SEGMENTS.map(segment => {
    const buyers = Math.round(baseBuyers(segment, year, quarter));
    if (buyers === 0) return null;
    const utility = others.map(f => f.devices.map(d => utilities(d.device, segment, f.reputation[segment], year, quarter)));
    return {
      segment, buyers,
      rivals: BUYER_TYPES.map((_, t) => knownSets(others.map((f, i) => firmPull(utility[i], t, f.pull ?? 1).pull), reach)),
    };
  }).filter(s => s !== null);

  return devices => {
    const units: Record<string, number> = Object.fromEntries(devices.map(d => [d.id, 0]));
    for (const { segment, buyers, rivals } of segments) {
      const utility = devices.map(d => utilities(d.device, segment, own.reputation[segment], year, quarter));
      BUYER_TYPES.forEach((type, t) => {
        const { parts, sum, pull } = firmPull(utility, t, own.pull ?? 1);
        if (sum <= 0) return;
        const { probability, total } = rivals[t];
        let share = 0;
        for (let set = 0; set < total.length; set++) share += probability[set] * pull / (total[set] + pull);
        parts.forEach((p, k) => { units[devices[k].id] += buyers * type.share * reachOf(own) * share * (p / sum); });
      });
    }
    return units;
  };
}

// ---------------------------------------------------------------------------
// Bekanntheit
// ---------------------------------------------------------------------------

/** So viele Käufer stolpern auch über eine völlig unbekannte Firma. */
const UNKNOWN_REACH = 0.05;
const AD_REACH = 0.3;
const FORGETTING = 0.06;

/** Bekanntheit in Punkten (0..100) → Anteil der Käufer, die die Firma kennen. */
export function awarenessToReach(points: number): number {
  return UNKNOWN_REACH + (1 - UNKNOWN_REACH) * Math.max(0, Math.min(100, points)) / 100;
}

/**
 * Bekanntheit nach Werbung und Mundpropaganda. Werbung erreicht nur Leute, die
 * die Firma noch nicht kennen; jedes Quartal vergessen einige sie wieder.
 */
export function nextAwareness(input: {
  points: number;
  /** Wirksames Marketing-Budget in $. */
  marketing: number;
  /** Budget, bei dem die Werbung halb so stark wirkt wie höchstens möglich. */
  halfEffectBudget: number;
  /** Anteil der Käufer, die im Vorquartal ein eigenes Gerät gekauft haben (0..1). */
  buyersShare: number;
}): number {
  const known = Math.max(0, Math.min(1, input.points / 100));
  const ads = AD_REACH * input.marketing / (input.marketing + input.halfEffectBudget);
  const wordOfMouth = Math.min(0.06, input.buyersShare * 0.5);
  const next = known + (1 - known) * (ads + wordOfMouth) - known * FORGETTING;
  return Math.max(0, Math.min(100, next * 100));
}

// ---------------------------------------------------------------------------
// Preiserhöhungen
// ---------------------------------------------------------------------------

/** So viel teurer darf ein Gerät von einem Quartal zum nächsten werden, ohne dass es jemand übel nimmt. */
export const PRICE_HIKE_TOLERANCE = 0.1;
/** Rufverlust je 100 % Preiserhöhung über der Toleranz. */
const HIKE_ANGER = 20;
const MAX_HIKE_ANGER = 15;

/**
 * Rufverlust (Punkte), wenn ein Gerät plötzlich viel teurer wird. Rivalen erhöhen
 * höchstens um 5 % auf einmal und bleiben damit immer unter der Toleranz.
 */
export function priceHikeAnger(lastPrice: number | undefined, price: number): number {
  if (!lastPrice) return 0;
  return Math.min(MAX_HIKE_ANGER, Math.max(0, price / lastPrice - 1 - PRICE_HIKE_TOLERANCE) * HIKE_ANGER);
}

// ---------------------------------------------------------------------------
// Preisempfehlung
// ---------------------------------------------------------------------------

/**
 * Niedrigster Preis, der ohne Konkurrenz mindestens 90 % des bestmöglichen Gewinns
 * bringt: fast derselbe Ertrag, aber mehr Kunden. Eine Orientierung nach denselben
 * Regeln wie der Verkauf, kein Versprechen.
 */
export function recommendPrice(d: Omit<MarketDevice, "price">, costPerSale: number, year: number, quarter: number): number {
  const options = Array.from({ length: 59 }, (_, i) => costPerSale * (1.25 + i * 0.05)).map(price => ({
    price,
    profit: (price * (1 - EconomyModel.ADMIN_SHARE) - costPerSale) * MARKET_SEGMENTS.reduce(
      (s, seg) => s + baseBuyers(seg, year, quarter) * soloInterest({ ...d, price }, seg, year, quarter), 0),
  }));
  const best = Math.max(...options.map(o => o.profit));
  return Math.round(options.find(o => o.profit >= best * 0.9)!.price / 10) * 10;
}
