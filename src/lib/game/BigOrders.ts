// ============================================================================
// BigOrders — Großaufträge: Ab 1984 fragt etwa jedes zweite Quartal ein Großkunde an.
//
//   Quartal 1  Die Anfrage liegt auf dem Schreibtisch: annehmen, mehr verlangen, ablehnen.
//              Am Ende des Quartals steht fest, wer den Auftrag bekommt.
//   Quartal 2  Geliefert wird vor allem anderen, aus Lager und Fertigung. Was fehlt,
//              kostet Vertragsstrafe und Ruf bei der Zielgruppe.
//
// Der Preis richtet sich nach dem billigsten Gerät, das die Ansprüche erfüllt. Ob er sich
// lohnt, hängt also davon ab, was die Firma baut. Was der Spieler nicht will, nimmt ein
// Rivale, der liefern kann. Reine Funktionen: gleicher Stand, gleiche Anfrage.
// ============================================================================

import { EconomyModel } from "@/components/EconomyModel";
import { COMPUTER_CASE_DEFS, hasBuiltInScreen, isCaseAvailable } from "@/data/computerCases";
import type { PartType } from "@/data/hardwareParts";
import { AREA_TO_ROLE, capForArea, effectiveSpend } from "@/lib/game/BudgetRules";
import { LINE, linesNext, slotFee } from "@/lib/game/Capacity";
import { nextQuarter, quarterIndex } from "@/lib/game/Difficulty";
import type { Forecast } from "@/lib/game/Forecast";
import { ORDINARY_CASE, ORDINARY_CASE_COST, usualBuyers, type MarketSegment } from "@/lib/game/Market";
import { rivalMaterial } from "@/lib/game/CompetitorAI";
import { advanceDevelopment } from "@/lib/game/ModelDevelopment";
import { draftSpec, draftUnitCost } from "@/lib/game/ModelFactory";
import type { GameState } from "@/lib/game/NewGame";
import { quarterRng } from "@/lib/game/rng";
import { stockOf } from "@/lib/game/Production";
import type { Competitor } from "@/lib/game/types";
import { StaffService } from "@/services/StaffService";
import type { ComputerModel } from "@/types/ComputerModel";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

export type OrderAnswer = "accept" | "more" | "decline";
export type OrderClient = "school" | "store" | "agency" | "bank" | "university" | "studio";

/** Was ein Großkunde verlangt. */
export interface OrderTerms {
  client: OrderClient;
  segment: MarketSegment;
  units: number;
  /** Preis je Gerät. */
  price: number;
  /** So viele Technik-Punkte muss das Gerät bei der Zielgruppe erreichen. */
  appeal: number;
  display: boolean;
  /** Mindestens so solide muss das Gehäuse sein. */
  sturdy?: number;
  /** Quartal der Lieferung. */
  year: number;
  quarter: number;
}

export interface BigOrders {
  /** Anfrage dieses Quartals. Ohne Antwort gilt sie als abgelehnt. */
  offer?: OrderTerms & { answer?: OrderAnswer };
  /** Angenommener Auftrag, der in diesem Quartal zu liefern ist. */
  due?: OrderTerms;
  /** Quartal der letzten Anfrage (quarterIndex). */
  last?: number;
}

/** Auftrag, den ein Rivale liefert; `cost` je Gerät, samt Versand und Verwaltung. */
export interface RivalOrder { units: number; price: number; cost: number }

/** Was aus einer Lieferung wurde. */
export interface OrderResult extends OrderTerms {
  device: string | null;
  delivered: number;
  revenue: number;
  penalty: number;
  /** Erlös abzüglich aller Kosten des Auftrags und der Strafe. */
  profit: number;
}

/** Wie die Anfrage ausging. */
export interface OrderOutcome { answer: OrderAnswer; won: boolean; terms: OrderTerms; rival: string | null }

export const FIRST_YEAR = 1984;
/** So viele Quartale liegen mindestens zwischen zwei Anfragen. */
const PAUSE = 2;
const LIKELY = 0.85;
/** Mehr verlangen heißt: um diesen Anteil mehr. */
export const MORE = 0.2;
/** Vertragsstrafe je fehlendem Gerät, Anteil am Preis. */
export const PENALTY = 0.3;
/** Ruf bei der Zielgruppe für eine volle Lieferung, und höchstens verlorener, wenn nichts kommt. */
export const REPUTATION = { kept: 4, broken: -12 };
/** Höchstens so viel verlangt ein Kunde, gemessen am besten Quartal der Firma. */
const REACH = 1.2;
const MIN_UNITS = 200;
/** Ein eigens gebautes Gerät kostet einen Rivalen so viel mehr als das sparsamste, das passt. */
const SPECIAL_BUILD = 1.1;

/** Ansprüche von … bis, Menge als Anteil der üblichen Käufer, Preis als Vielfaches der Selbstkosten. */
const CLIENTS: Record<OrderClient, {
  segment: MarketSegment; appeal: [number, number]; share: [number, number]; margin: [number, number]; display: boolean; sturdy?: boolean; from?: number;
}> = {
  school: { segment: "gamer", appeal: [45, 62], share: [0.07, 0.14], margin: [1.3, 2.2], display: true },
  store: { segment: "gamer", appeal: [58, 76], share: [0.08, 0.16], margin: [1.15, 1.9], display: false },
  agency: { segment: "business", appeal: [55, 72], share: [0.12, 0.25], margin: [1.6, 3.2], display: true },
  bank: { segment: "business", appeal: [66, 82], share: [0.1, 0.22], margin: [1.4, 3], display: true, sturdy: true },
  university: { segment: "workstation", appeal: [64, 80], share: [0.3, 0.6], margin: [1.6, 3.6], display: true, from: 1987 },
  studio: { segment: "workstation", appeal: [76, 86], share: [0.2, 0.45], margin: [1.6, 3.6], display: true, from: 1987 },
};

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const round = (n: number, step: number) => Math.round(n / step) * step;

// --- Was ein passendes Gerät kostet --------------------------------------------

const TYPES: PartType[] = ["cpu", "gpu", "memory", "sound", "storage", "display"];
const cheapest = new Map<string, number | null>();

/**
 * Selbstkosten eines sparsam gebauten Geräts, das die Ansprüche erfüllt: Schritt für Schritt
 * das Teil, das je Dollar am meisten bringt. null, wenn es das noch nicht gibt.
 */
function fairCost(segment: MarketSegment, appeal: number, display: boolean, year: number, quarter: number): number | null {
  const key = [segment, appeal, display, year, quarter].join();
  if (cheapest.has(key)) return cheapest.get(key)!;
  const offered = HardwareManager.getAvailableComponents(year, quarter, []).filter(c => c.available);
  const of = (type: PartType) => offered.filter(c => c.type === type).sort((a, b) => a.cost - b.cost);
  let parts = new Map<PartType, HardwareComponent>();
  for (const type of ["cpu", "memory", ...(display ? ["display"] : [])] as PartType[]) if (of(type)[0]) parts.set(type, of(type)[0]);
  const score = (p: Map<PartType, HardwareComponent>) => EconomyModel.calculateSegmentAppeal(
    { ...draftSpec([...p.values()]), price: 0, releaseYear: year, releaseQuarter: quarter }, segment, year, quarter);
  const costOf = (p: Map<PartType, HardwareComponent>) => draftUnitCost([...p.values()], ORDINARY_CASE_COST, year, quarter);
  let now = score(parts);
  while (now < appeal) {
    const steps = TYPES.flatMap(type => of(type).filter(c => c.cost > (parts.get(type)?.cost ?? -1)).map(c => {
      const next = new Map(parts).set(type, c), points = score(next);
      return { next, points, value: (Math.min(points, appeal) - now) / Math.max(1, costOf(next) - costOf(parts)) };
    })).filter(s => s.points > now + 0.01).sort((a, b) => b.value - a.value);
    if (!steps[0]) break;
    parts = steps[0].next;
    now = steps[0].points;
  }
  const cost = now < appeal ? null : EconomyModel.breakEvenPrice(costOf(parts), year);
  cheapest.set(key, cost);
  return cost;
}

// --- Anfragen ------------------------------------------------------------------

/** Die Anfrage für dieses Quartal; geliefert würde im nächsten. */
function newOffer(year: number, quarter: number, unitHistory: number[], salt?: string): OrderTerms | undefined {
  const at = nextQuarter(year, quarter);
  const best = Math.max(0, ...unitHistory);
  const rng = quarterRng("bigOrder", year, quarter, salt);
  if (year < FIRST_YEAR || at.year > 1992 || best * REACH < MIN_UNITS || rng() > LIKELY) return undefined;
  const open = (Object.keys(CLIENTS) as OrderClient[]).filter(c => year >= (CLIENTS[c].from ?? 0));
  const client = open[Math.floor(rng() * open.length)], c = CLIENTS[client];
  const between = ([low, high]: [number, number]) => low + rng() * (high - low);
  let appeal = Math.round(between(c.appeal));
  const share = between(c.share), margin = between(c.margin);
  while (fairCost(c.segment, appeal, c.display, at.year, at.quarter) === null && appeal > 30) appeal -= 4;
  const cost = fairCost(c.segment, appeal, c.display, at.year, at.quarter);
  if (cost === null) return undefined;
  const sturdy = c.sturdy && COMPUTER_CASE_DEFS.some(d => d.quality >= 70 && isCaseAvailable(d, year, quarter)) ? 70 : undefined;
  return {
    client, segment: c.segment, appeal, display: c.display, ...(sturdy && { sturdy }), ...at,
    units: round(clamp(share * usualBuyers(year, quarter)[c.segment], MIN_UNITS, best * REACH), best < 2000 ? 50 : 100),
    price: round(cost * margin, 10),
  };
}

// --- Wer liefern kann ------------------------------------------------------------

export type OrderDevice = Pick<ComputerModel, "cpu" | "gpu" | "ram" | "sound" | "accessories"> & { case?: { id?: string; quality: number } };
const hasScreen = (d: OrderDevice) =>
  hasBuiltInScreen(d.case?.id) || (d.accessories ?? []).some(a => HardwareManager.getAccessory(a)?.type === "display");

export type OrderGap = "appeal" | "display" | "sturdy";
/** Was dem Gerät für diesen Auftrag fehlt, gemessen am Stand der Technik bei der Lieferung. */
export function orderGaps(d: OrderDevice, o: OrderTerms): OrderGap[] {
  const gaps: OrderGap[] = [];
  if (appealFor(d, o) < o.appeal) gaps.push("appeal");
  if (o.display && !hasScreen(d)) gaps.push("display");
  if (o.sturdy && (d.case?.quality ?? ORDINARY_CASE) < o.sturdy) gaps.push("sturdy");
  return gaps;
}
export const appealFor = (d: OrderDevice, o: OrderTerms): number =>
  Math.round(EconomyModel.calculateSegmentAppeal({ ...d, price: o.price }, o.segment, o.year, o.quarter));

/** Mit diesem Gerät wird geliefert: dem günstigsten, das passt. */
export function supplierOf<T extends OrderDevice>(models: T[], o: OrderTerms): T | null {
  const cost = (m: T) => EconomyModel.calculateBOMCostsWithDecay(m, o.year, o.quarter);
  return models.filter(m => orderGaps(m, o).length === 0).sort((a, b) => cost(a) - cost(b))[0] ?? null;
}

/** Was ein Rivale je Gerät ausgibt: für ein eigenes, das passt, oder ein eigens dafür gebautes. null, wenn er nicht liefern kann. */
function rivalUnitCost(r: Competitor, o: OrderTerms): number | null {
  // Solide Gehäuse führt kein Rivale.
  if (o.sturdy) return null;
  const own = r.models.filter(m => m.spec && orderGaps(m.spec as OrderDevice, o).length === 0)
    .map(m => EconomyModel.breakEvenPrice(rivalMaterial(m.spec!, o.year, o.quarter), o.year));
  const special = fairCost(o.segment, o.appeal, o.display, o.year, o.quarter);
  return Math.min(...own, special === null ? Infinity : special * SPECIAL_BUILD);
}

/** Der Rivale, der den Auftrag nähme: der stärkste in der Zielgruppe, der daran verdient. */
export function rivalFor(rivals: Competitor[], o: OrderTerms): { rival: Competitor; order: RivalOrder } | null {
  const able = rivals.filter(r => r.status !== "bankrupt").flatMap(rival => {
    const cost = rivalUnitCost(rival, o);
    return cost !== null && cost < o.price ? [{ rival, order: { units: o.units, price: o.price, cost: Math.round(cost) } }] : [];
  });
  const strength = ({ rival }: { rival: Competitor }) => (rival.segment === o.segment ? 1000 : 0) + rival.marketShare;
  return able.sort((a, b) => strength(b) - strength(a))[0] ?? null;
}

// --- Aussichten für den Spieler ----------------------------------------------------

type Orders = Pick<GameState, "year" | "quarter" | "models" | "competitors" | "company" | "budget" | "staff" | "bigOrders">;

/** Geräte, die bei der Lieferung fertig sind. */
function readyModels(g: Orders): ComputerModel[] {
  const staff = StaffService.aggregate(g.staff ?? []);
  const spend = effectiveSpend(g.budget.development, capForArea("development", staff), staff.byRole[AREA_TO_ROLE.development] > 0);
  const at = nextQuarter(g.year, g.quarter);
  const soon = advanceDevelopment(advanceDevelopment(g.models, spend, g.year, g.quarter), spend, at.year, at.quarter) as ComputerModel[];
  return soon.filter(m => m.status === "released");
}

/** Wie wahrscheinlich der Kunde den höheren Preis zahlt (0..1). */
export function moreChance(g: Pick<Orders, "company" | "competitors">, o: OrderTerms, appeal: number): number {
  const reputation = g.company.segmentReputation?.[o.segment] ?? g.company.reputation;
  return Math.round(20 * clamp(
    0.4 + (reputation - 50) / 125 + (g.company.brandImage ?? 0) * 0.3 + Math.max(0, appeal - o.appeal) / 100 - (rivalFor(g.competitors ?? [], o) ? 0.15 : 0),
    0.1, 0.9)) / 20;
}

/** Was die Prognose über das nächste Quartal weiß. */
export interface NextQuarter {
  /** Teilepreise und eigene Vorteile gegenüber der Preisliste. */
  costFactor: number;
  /** Erwarteter Absatz am Markt und Teile je Gerät. */
  units: number;
  material: number;
  /** Geld für die Fertigung; höchstens reservierbare Plätze samt eigener Linien. */
  funds: number;
  limit: number;
  /** Für so viele Geräte gibt es dann Teile. */
  parts: number;
}
export const nextQuarterOf = (f: Pick<Forecast, "capacity" | "supply">): NextQuarter =>
  ({ ...f.capacity.next, costFactor: f.supply.next.costFactor, limit: f.capacity.limit + linesNext(f.capacity.now) * LINE.units, parts: f.supply.next.available });

/** Rechnet den Auftrag durch. */
export function orderOutlook(g: Orders, o: OrderTerms, next: NextQuarter) {
  const ready = readyModels(g);
  const supplier = supplierOf(ready, o);
  const devices = g.models.filter(m => m.status !== "discontinued").map(m => ({
    id: m.id, name: m.displayName || m.name, appeal: appealFor(m, o),
    gaps: orderGaps(m, o), late: !ready.some(r => r.id === m.id),
  }));
  const material = supplier && EconomyModel.calculateBOMCostsWithDecay(supplier, o.year, o.quarter) * next.costFactor;
  const unitCost = material && EconomyModel.costPerSale(material, o.year) + slotFee(o.year);
  const taker = rivalFor(g.competitors ?? [], o), fair = fairCost(o.segment, o.appeal, o.display, o.year, o.quarter);
  const gainWith = (breakEven: number) => Math.round(o.units * ((o.price - breakEven) * (1 - EconomyModel.ADMIN_SHARE) - slotFee(o.year)));
  // Erst der Auftrag, dann der Markt: Plätze, Teile und Geld reichen vielleicht nicht für beides.
  const build = material ? Math.max(0, o.units - stockOf(supplier)) : 0;
  const most = Math.min(next.limit, next.parts);
  const left = Math.min(most - build, (next.funds - build * EconomyModel.productionCost(material ?? 0)) / Math.max(1, EconomyModel.productionCost(next.material)));
  /** So viele Geräte des Auftrags lassen sich nicht bauen, und so viele fehlen am Markt. */
  const short = material ? Math.round(clamp(build - Math.min(most, next.funds / EconomyModel.productionCost(material)), 0, build)) : 0;
  const crowded = Math.round(clamp(next.units - left, 0, next.units));
  /** Gewinn an dem, was fertig wird, abzüglich der Strafe für den Rest. */
  const gainAt = (price: number) => unitCost === null ? null
    : Math.round((o.units - short) * (price * (1 - EconomyModel.ADMIN_SHARE) - unitCost) - short * price * PENALTY);
  return {
    supplier: supplier && { id: supplier.id, name: supplier.displayName || supplier.name }, devices,
    gain: gainAt(o.price), gainMore: gainAt(raised(o).price),
    short, crowded,
    /** Nur die Teile reichen nicht. */
    scarce: short > 0 && next.parts < next.limit && build > next.parts,
    penalty: Math.round(o.units * o.price * PENALTY),
    chance: moreChance(g, o, supplier ? appealFor(supplier, o) : o.appeal),
    /** Wer den Auftrag sonst bekäme, und was daran zu verdienen ist. */
    rival: taker?.rival ?? null, rivalGain: taker ? gainWith(taker.order.cost) : 0,
    /** Gewinn mit einem eigens dafür gebauten, sparsamen Gerät, ohne dessen Entwicklung. */
    gainSpecial: fair === null ? null : gainWith(fair),
  };
}

export const raised = (o: OrderTerms): OrderTerms => ({ ...o, price: round(o.price * (1 + MORE), 5) });

export const answerOrder = <T extends Pick<GameState, "bigOrders">>(g: T, answer: OrderAnswer | undefined): T =>
  g.bigOrders?.offer ? { ...g, bigOrders: { ...g.bigOrders, offer: { ...g.bigOrders.offer, answer } } } : g;

/** Der zugesagte Auftrag, den gerade dieses Gerät erfüllen soll. Wer es vom Markt nimmt, liefert ein anderes oder gar keines. */
export function promisedFor(g: Pick<GameState, "bigOrders" | "models">, id: string): OrderTerms | null {
  const order = g.bigOrders?.due ?? orderAhead(g.bigOrders);
  return order && supplierOf(g.models.filter(m => m.status === "released"), order)?.id === id ? order : null;
}

/** Was im nächsten Quartal voraussichtlich zu liefern ist (für die Empfehlung, wie viele Plätze zu reservieren sind). */
export const orderAhead = (b: BigOrders | undefined): OrderTerms | null =>
  b?.offer?.answer === "accept" || b?.offer?.answer === "more" ? b.offer : null;

// --- Quartalsende --------------------------------------------------------------------

/** Entscheidet die Anfrage dieses Quartals und stellt die nächste. */
export function advanceOrders(g: Orders & Pick<GameState, "seedSalt">, unitHistory: number[]) {
  const now = quarterIndex(g.year, g.quarter), next = nextQuarter(g.year, g.quarter);
  const { offer, last } = g.bigOrders ?? {};
  let outcome: OrderOutcome | null = null;
  let rivalOrder: (RivalOrder & { rival: string }) | null = null;
  if (offer) {
    const { answer = "decline", ...terms } = offer;
    const supplier = supplierOf(readyModels(g), terms);
    const won = answer === "accept" || (answer === "more"
      && quarterRng("bigOrderMore", g.year, g.quarter, g.seedSalt)() < moreChance(g, terms, supplier ? appealFor(supplier, terms) : terms.appeal));
    const taker = won ? null : rivalFor(g.competitors ?? [], terms);
    if (taker) rivalOrder = { rival: taker.rival.id, ...taker.order };
    outcome = { answer, won, terms: won && answer === "more" ? raised(terms) : terms, rival: taker?.rival.id ?? null };
  }
  const due = outcome?.won ? outcome.terms : undefined;
  const fresh = !due && now + 1 - (last ?? -PAUSE) >= PAUSE ? newOffer(next.year, next.quarter, unitHistory, g.seedSalt) : undefined;
  const bigOrders: BigOrders = { ...(due && { due }), ...(fresh && { offer: fresh }), last: fresh ? now + 1 : last };
  return { bigOrders, outcome, rivalOrder };
}
