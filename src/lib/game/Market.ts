// ============================================================================
// Market — ein gemeinsamer Markt für alle Firmen.
//
// Jede Käuferin und jeder Käufer wählt zwischen allen Geräten, die sie kennen,
// und "nichts kaufen". Spieler und Rivalen stehen mit denselben Regeln im
// selben Topf: Was der eine gewinnt, verliert der andere oder der Nichtkauf.
//
//   1. Nutzen eines Geräts = Technik + Gehäuse − Preis + Alter + Ruf (utility)
//   2. Geräte derselben Firma teilen sich deren Käufer (kein Vorteil durch Kopien)
//   3. Bekanntheit entscheidet, wie viele die Firma überhaupt in Betracht ziehen
//   4. Wer schon ein Gerät einer Familie besitzt, bleibt ihr eher treu (Family.ts)
//   5. Verkauft wird nur, was lieferbar ist; wer zu spät kommt, wählt neu
//
// Reine Funktionen: gleiche Eingaben, gleiches Ergebnis.
// ============================================================================

import { EconomyModel } from "@/components/EconomyModel";
import { getParadigmSegmentSizeMultiplier } from "@/lib/game/ParadigmEvents";
import { familyDrag, familyOf, loyaltyBonus, type FamilyMember, type Loyalty } from "@/lib/game/Family";
import { hashSeed, mulberry32 } from "@/lib/game/rng";

export type MarketSegment = "gamer" | "business" | "workstation";
export const MARKET_SEGMENTS: MarketSegment[] = ["gamer", "business", "workstation"];

export const PLAYER_ID = "player";

/** Bauteile, Gehäuse, Erscheinungsdatum und Familie — mehr weiß der Markt nicht über ein Gerät. */
export interface MarketDevice extends FamilyMember {
  cpu: string;
  gpu?: string;
  ram: string;
  sound?: string;
  accessories?: string[];
  /** Ohne Angabe (Rivalen, sehr alte Spielstände) ein gewöhnliches Gehäuse. */
  case?: CaseLook;
  price: number;
  releaseYear: number;
  releaseQuarter: number;
}

/** Aussehen und Verarbeitung des Gehäuses (0..100). */
export interface CaseLook {
  design: number;
  quality: number;
  /** Einkaufspreis; ohne Angabe der eines gewöhnlichen Gehäuses. */
  price?: number;
}

export interface MarketFirm {
  id: string;
  /** Anteil der Käufer, die die Firma kennen (0..1). */
  awareness: number;
  /** Ruf je Zielgruppe (0..100, 50 = neutral). */
  reputation: Record<MarketSegment, number>;
  /** Markenbild (0 = gewöhnlich, 1 = edel), siehe nextImage. */
  image?: number;
  /** Zugkraft-Faktor aus Großprojekten oder Neuheiten (1 = neutral). */
  pull?: number;
  /** Anteil der Käufer, die schon ein Gerät der Firma besitzen, je Familie. */
  loyalty?: Loyalty;
  /** `stock`: lieferbare Stückzahl; ohne Angabe unbegrenzt. */
  devices: { id: string; device: MarketDevice; stock?: number }[];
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
export const baseBuyers = (segment: MarketSegment, year: number, quarter: number): number =>
  yearlyBuyers(segment, year, quarter) * EconomyModel.getSeasonalityFactor(quarter);

/** Übliche Käuferzahl eines Quartals ohne Saison. */
function yearlyBuyers(segment: MarketSegment, year: number, quarter: number): number {
  const y = year - 1983;
  const size = segment === "gamer" ? 90_000 + y * 12_000
    : segment === "business" ? 30_000 + y * 3_000
    : year >= 1987 ? 4_000 + (year - 1987) * 1_500 : 0;
  return size * getParadigmSegmentSizeMultiplier(segment, year, quarter);
}

/** Dieselbe Zahl für alle Zielgruppen; Maßstab für die Stammkunden. */
export const usualBuyers = (year: number, quarter: number): Record<MarketSegment, number> => ({
  gamer: yearlyBuyers("gamer", year, quarter), business: yearlyBuyers("business", year, quarter),
  workstation: yearlyBuyers("workstation", year, quarter),
});

/** So ist ein gewöhnliches Gehäuse; es nützt und schadet nicht. */
export const ORDINARY_CASE = 60;
/** Was es kostet. */
export const ORDINARY_CASE_COST = 60;
/** Nutzen je 100 Punkte über dem gewöhnlichen Gehäuse. */
const CASE_WEIGHT: Record<MarketSegment, number> = { gamer: 0.8, business: 0.8, workstation: 1.2 };
/** Worauf die Zielgruppe beim Gehäuse achtet: Spieler auf das Aussehen, Büros und Profis auf die Verarbeitung. */
export const caseAspect = (segment: MarketSegment): keyof CaseLook => segment === "gamer" ? "design" : "quality";

const caseUtility = (d: MarketDevice, segment: MarketSegment): number =>
  CASE_WEIGHT[segment] * ((d.case?.[caseAspect(segment)] ?? ORDINARY_CASE) - ORDINARY_CASE) / 100;

/** Nutzen ohne Preis und Käufertyp: Gehäuse, Alter, Vertrauen und Altlasten der Familie. */
function commonUtility(d: MarketDevice, segment: MarketSegment, reputation: number, year: number, quarter: number): number {
  const age = EconomyModel.calculateObsolescenceFactor(d.releaseYear, d.releaseQuarter, year, quarter);
  let u = Math.log(age) + ((reputation - 50) / 100) * REPUTATION_WEIGHT + caseUtility(d, segment) - familyDrag(d);
  if (segment !== "gamer") {
    const trustPrice = EconomyModel.getSegmentMaxPrice(segment, year, quarter) * PRO_TRUST_PRICE;
    if (d.price < trustPrice) u -= 1 - d.price / trustPrice;
  }
  return u;
}

// Markenbild: Wer fast nur edle Geräte verkauft, bekommt mit der Zeit einen Namen, für den manche Käufer mehr zahlen.
/** Ab wann Technik-Wert, Gehäuse und Preis (als Vielfaches der Teile) edel wirken und wie viel dann bis zum Höchstwert fehlt. */
const FINE = { appeal: [70, 20], case: [ORDINARY_CASE, 20], price: [2.6, 0.6] } as const;
/** So edel wirkt ein sonst edles Gerät in einem gewöhnlichen Gehäuse. */
const PLAIN_CASE = 0.3;
/** Um diesen Anteil mehr gibt jeder Käufertyp für ein ganz edles Gerät einer ganz edlen Marke aus. */
const IMAGE_BUDGET = [0, 0.17, 0.45];
/** So viel vom Markenbild erneuert sich in einem Quartal durch das, was die Firma verkauft. */
const IMAGE_PACE = 0.2;

const ramp = (value: number, [from, width]: readonly [number, number]) => Math.max(0, Math.min(1, (value - from) / width));

/** Wie edel (0..1) ein Gerät auf eine Zielgruppe wirkt: starke Technik, schönes Gehäuse und ein Preis, den nicht jeder zahlt. */
export function finesse(d: MarketDevice, segment: MarketSegment, year: number, quarter: number): number {
  const look = ramp(d.case?.[caseAspect(segment)] ?? ORDINARY_CASE, FINE.case);
  return ramp(d.price / EconomyModel.calculateBOMCostsWithDecay({ ...d, case: { price: d.case?.price ?? ORDINARY_CASE_COST } }, year, quarter), FINE.price)
    * ramp(EconomyModel.calculateSegmentAppeal(d, segment, year, quarter), FINE.appeal)
    * (PLAIN_CASE + (1 - PLAIN_CASE) * look);
}

/** Was einem Gerät fehlt, um bei seiner besten Zielgruppe edel zu wirken, vom Preis abgesehen. */
export function missingFinesse(d: Omit<MarketDevice, "price">, year: number, quarter: number): ("technology" | "case")[] {
  const fits = MARKET_SEGMENTS.filter(s => yearlyBuyers(s, year, quarter) > 0).map(s => ({
    technology: ramp(EconomyModel.calculateSegmentAppeal(d, s, year, quarter), FINE.appeal),
    case: ramp(d.case?.[caseAspect(s)] ?? ORDINARY_CASE, FINE.case),
  }));
  const value = (f: typeof fits[number]) => f.technology * (PLAIN_CASE + (1 - PLAIN_CASE) * f.case);
  const best = fits.reduce((a, b) => value(b) > value(a) ? b : a);
  return (["technology", "case"] as const).filter(part => best[part] < 0.5);
}

/** Markenbild in Worten: ab wann die Käufer einen Unterschied machen. */
export const imageLevel = (image = 0): "ordinary" | "upscale" | "noble" => image < 0.15 ? "ordinary" : image < 0.5 ? "upscale" : "noble";

/** Markenbild (0..1) nach einem Quartal. Ohne Verkäufe bleibt es, wie es ist. */
export function nextImage(image: number, devices: MarketFirm["devices"], units: Record<string, Record<MarketSegment, number>>, year: number, quarter: number): number {
  let sold = 0, fine = 0;
  for (const { id, device } of devices) for (const s of MARKET_SEGMENTS) {
    const n = units[id]?.[s] ?? 0;
    sold += n;
    if (n > 0) fine += n * finesse(device, s, year, quarter);
  }
  return sold > 0 ? image + IMAGE_PACE * (fine / sold - image) : image;
}

/** Nutzen je Käufertyp. 0 entspricht "nichts kaufen". `loyal`: Anteil der Käufer, die schon ein Gerät der Familie besitzen. */
function utilities(d: MarketDevice, segment: MarketSegment, reputation: number, year: number, quarter: number, loyal = 0, image = 0): number[] {
  const appeal = EconomyModel.calculateSegmentAppeal(d, segment, year, quarter);
  const maxPrice = EconomyModel.getSegmentMaxPrice(segment, year, quarter);
  const common = commonUtility(d, segment, reputation, year, quarter) + loyaltyBonus(segment, loyal);
  const esteem = image > 0 ? image * finesse(d, segment, year, quarter) : 0;
  return BUYER_TYPES.map((t, i) => common + t.quality * ((appeal - NEUTRAL_APPEAL) / 50)
    - PRICE_WEIGHT * (d.price / (maxPrice * t.budget * (1 + IMAGE_BUDGET[i] * esteem))) - RELUCTANCE);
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

/** Nutzen aller Geräte einer Firma, je Gerät und Käufertyp. */
const firmUtilities = (f: MarketFirm, devices: MarketFirm["devices"], segment: MarketSegment, year: number, quarter: number): number[][] =>
  devices.map(({ id, device }) => utilities(
    device, segment, f.reputation[segment], year, quarter, f.loyalty?.[familyOf({ id, family: device.family })]?.[segment], f.image));

/** Zugkraft einer Firma auf einen Käufertyp und deren Aufteilung auf ihre Geräte. */
function firmPull(utility: number[][], type: number, factor: number, open?: boolean[]): { parts: number[]; sum: number; pull: number } {
  const parts = utility.map((u, k) => open && !open[k] ? 0 : Math.exp(u[type] / SIBLING_INDEPENDENCE));
  const sum = parts.reduce((s, p) => s + p, 0);
  return { parts, sum, pull: sum > 0 ? Math.pow(sum, SIBLING_INDEPENDENCE) * factor : 0 };
}

const buyersIn = ({ year, quarter, buyersAt, demand }: MarketInput, segment: MarketSegment): number =>
  Math.round(baseBuyers(segment, buyersAt?.year ?? year, buyersAt?.quarter ?? quarter) * Math.max(0, demand[segment]));

interface Offer {
  firm: MarketFirm;
  /** Zugkraft-Faktor aus Großprojekten und Zufall. */
  factor: number;
  /** Nutzen je Gerät und Käufertyp. */
  utility: number[][];
}

function offersIn({ year, quarter, firms, seed, luck }: MarketInput, segment: MarketSegment): Offer[] {
  return firms.filter(f => f.devices.length > 0).map(f => ({
    firm: f,
    // Eigener Zufall je Firma: Ein neuer Rivale verschiebt nicht die Würfe der anderen.
    factor: (f.pull ?? 1) * (luck?.(f.id) ?? 1 - NOISE + 2 * NOISE * mulberry32(hashSeed(`${seed}|${f.id}|${segment}`))()),
    utility: firmUtilities(f, f.devices, segment, year, quarter),
  }));
}

/** Ein Teil des Quartals, in dem dieselben Geräte lieferbar sind. */
interface Phase {
  /** Anteil des Quartals (alle zusammen 1). */
  share: number;
  /** Lieferbar? Je Firma mit Geräten und Gerät. */
  open: boolean[][];
}

/**
 * Käufer kommen gleichmäßig über das Quartal. Ist ein Gerät ausverkauft, wählen
 * alle Späteren unter dem, was noch da ist: ein anderes Gerät oder nichts.
 */
function sellThrough(input: MarketInput) {
  const segments = MARKET_SEGMENTS.map(segment => ({ segment, buyers: buyersIn(input, segment), offers: offersIn(input, segment) }));
  const firms = input.firms.filter(f => f.devices.length > 0);
  const left = firms.map(f => f.devices.map(d => d.stock ?? Infinity));
  const sold = segments.map(() => firms.map(f => f.devices.map(() => 0)));
  const phases: Phase[] = [];

  for (let rest = 1; rest > 0;) {
    const open = left.map(devices => devices.map(n => n > 0));
    // Verkäufe, wenn es das ganze Quartal so bliebe.
    const pace = segments.map(({ buyers, offers }) => {
      const units = firms.map(f => f.devices.map(() => 0));
      if (buyers > 0) BUYER_TYPES.forEach((type, t) => {
        const nested = offers.map((o, i) => firmPull(o.utility, t, o.factor, open[i]));
        const share = choiceShares(nested.map(n => n.pull), firms.map(reachOf));
        nested.forEach((n, i) => {
          if (n.sum <= 0) return;
          const firmUnits = buyers * type.share * share[i];
          n.parts.forEach((p, k) => { units[i][k] += firmUnits * (p / n.sum); });
        });
      });
      return units;
    });
    const paceOf = (i: number, k: number) => pace.reduce((s, units) => s + units[i][k], 0);
    let share = rest;
    left.forEach((devices, i) => devices.forEach((n, k) => { if (open[i][k] && paceOf(i, k) > 0) share = Math.min(share, n / paceOf(i, k)); }));
    left.forEach((devices, i) => devices.forEach((n, k) => {
      const units = paceOf(i, k) * share;
      pace.forEach((p, s) => { sold[s][i][k] += p[i][k] * share; });
      devices[k] = n - units < 1e-6 ? 0 : n - units;
    }));
    phases.push({ share, open });
    rest = share >= rest ? 0 : rest - share;
  }
  return { segments, firms, left, sold, phases };
}

export function resolveMarket(input: MarketInput): MarketResult {
  const zero = (): Record<MarketSegment, number> => ({ gamer: 0, business: 0, workstation: 0 });
  const { segments, firms, left, sold } = sellThrough(input);
  const units: MarketResult["units"] = {};
  for (const f of input.firms) units[f.id] = Object.fromEntries(f.devices.map(d => [d.id, zero()]));
  const buyers = zero();
  for (const s of segments) buyers[s.segment] = s.buyers;
  const undecided = { ...buyers };

  firms.forEach((f, i) => f.devices.forEach((d, k) => {
    const exact = segments.map((_, s) => sold[s][i][k]);
    const whole = exact.map(Math.floor);
    // Ausverkauft heißt: Auch das letzte Gerät ist weg.
    if (d.stock !== undefined && left[i][k] === 0) {
      const byRest = exact.map((n, s) => ({ s, rest: n - whole[s] })).sort((a, b) => b.rest - a.rest);
      const missing = d.stock - whole.reduce((sum, n) => sum + n, 0);
      for (let j = 0; j < missing; j++) whole[byRest[j % byRest.length].s]++;
    }
    segments.forEach(({ segment }, s) => {
      units[f.id][d.id][segment] = whole[s];
      undecided[segment] -= whole[s];
    });
  }));
  return { units, buyers, undecided };
}

/** Derselbe Markt, in dem niemand (oder nur die genannte Firma nicht) ausverkauft sein kann: was die Käufer haben wollten. */
export const withoutStockLimits = <T extends { firms: MarketFirm[] }>(input: T, firmId?: string): T => ({
  ...input,
  firms: input.firms.map(f => firmId && f.id !== firmId ? f : { ...f, devices: f.devices.map(({ id, device }) => ({ id, device })) }),
});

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
  const { segments, phases } = sellThrough(input);
  const { buyers, offers } = segments.find(s => s.segment === segment)!;
  const own = offers.findIndex(o => o.firm.id === firmId);
  const reach = reachOf(input.firms.find(f => f.id === firmId)!);
  const sold = offers.map(() => 0);
  if (own >= 0 && buyers > 0) for (const phase of phases) BUYER_TYPES.forEach((type, t) => {
    const pulls = offers.map((o, i) => firmPull(o.utility, t, o.factor, phase.open[i]).pull);
    const { probability, total } = knownSets(pulls, offers.map(o => reachOf(o.firm)));
    for (let set = 0; set < total.length; set++) {
      if (!(set >> own & 1)) continue;
      const perPull = buyers * phase.share * type.share * probability[set] / total[set];
      for (let i = 0; i < pulls.length; i++) if (set >> i & 1) sold[i] += perPull * pulls[i];
    }
  });
  const others: Record<string, number> = {};
  offers.forEach((o, i) => { if (i !== own) others[o.firm.id] = Math.round(sold[i]); });
  // Dieselbe Zahl wie in der Abrechnung, dort sind die letzten Geräte verteilt.
  const mine = Object.values(resolveMarket(input).units[firmId]).reduce((s, d) => s + d[segment], 0);
  const unaware = Math.round(buyers * (1 - reach));
  return {
    buyers, unaware, own: mine, others,
    nothing: Math.max(0, buyers - unaware - mine - Object.values(others).reduce((s, n) => s + n, 0)),
  };
}

/**
 * Was eine Firma mit anderen Geräten verkaufen würde, wenn alle übrigen
 * stillhalten: dieselbe Rechnung wie resolveMarket ohne Zufall und Ausverkauf (ohne
 * `demand` bei normaler Konjunktur), aber viele Varianten nacheinander schnell. Ergebnis je Gerät.
 */
export function previewSales(
  { year, quarter, firms, demand }: Pick<MarketInput, "year" | "quarter" | "firms"> & Partial<Pick<MarketInput, "demand">>, firmId: string,
): (devices: MarketFirm["devices"]) => Record<string, number> {
  const own = firms.find(f => f.id === firmId)!;
  const others = firms.filter(f => f.id !== firmId && f.devices.length > 0);
  const reach = others.map(reachOf);
  const segments = MARKET_SEGMENTS.map(segment => {
    const buyers = Math.round(baseBuyers(segment, year, quarter) * (demand?.[segment] ?? 1));
    if (buyers === 0) return null;
    const utility = others.map(f => firmUtilities(f, f.devices, segment, year, quarter));
    return {
      segment, buyers,
      rivals: BUYER_TYPES.map((_, t) => knownSets(others.map((f, i) => firmPull(utility[i], t, f.pull ?? 1).pull), reach)),
    };
  }).filter(s => s !== null);

  return devices => {
    const units: Record<string, number> = Object.fromEntries(devices.map(d => [d.id, 0]));
    for (const { segment, buyers, rivals } of segments) {
      const utility = firmUtilities(own, devices, segment, year, quarter);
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
 * Niedrigster Preis, der mindestens 90 % des bestmöglichen Gewinns bringt: fast derselbe
 * Ertrag, aber mehr Kunden. `units`: Verkäufe des Geräts auf dem betrachteten Markt
 * (siehe MarketView). Eine Orientierung nach denselben Regeln wie der Verkauf, kein Versprechen.
 */
export function recommendPrice<D extends Omit<MarketDevice, "price">>(d: D, costPerSale: number, units: (device: D & { price: number }) => number): number {
  const options = Array.from({ length: 59 }, (_, i) => costPerSale * (1.25 + i * 0.05)).map(price => ({
    price, profit: (price * (1 - EconomyModel.ADMIN_SHARE) - costPerSale) * units({ ...d, price }),
  }));
  const best = Math.max(...options.map(o => o.profit));
  return Math.round(options.find(o => o.profit >= best * 0.9)!.price / 10) * 10;
}
