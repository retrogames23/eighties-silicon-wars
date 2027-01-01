// ============================================================================
// SalesAnalysis — warum sich die eigenen Verkäufe geändert haben und wohin die
// Käufer gegangen sind.
//
// Ursachen: Der Markt des Vorquartals wird Schritt für Schritt in den neuen
// verwandelt (Saison, Konjunktur, eigener Preis, jeder Rivale einzeln …). Jeder
// Schritt läuft durch dieselbe Marktrechnung wie der Verkauf; die Differenz ist
// sein Beitrag. Weil die Reihenfolge das Ergebnis färbt, wird vorwärts und
// rückwärts gerechnet und gemittelt. Gerechnet wird mit dem, was die Käufer haben
// wollten. Was uns mangels Geräten entging, ist die eigene Ursache "soldOut"; was
// wir gewannen, weil Rivalen ausverkauft waren, "rivalsSoldOut". Die Summe ergibt exakt die Veränderung.
// ============================================================================

import { EconomyModel } from "@/components/EconomyModel";
import type { Competitor, QuarterTurnResult } from "@/lib/game/types";
import {
  customerFlow, MARKET_SEGMENTS, PLAYER_ID, resolveMarket, withoutStockLimits,
  type CustomerFlow, type MarketDevice, type MarketFirm, type MarketInput, type MarketSegment,
} from "@/lib/game/Market";
import type { RivalMove } from "@/lib/game/RivalTurn";

/** Alles, was die Verkäufe eines Quartals bestimmt hat — wird mitgespeichert. */
export type MarketSnapshot = Pick<MarketInput, "year" | "quarter" | "firms" | "demand" | "seed">;

export type SalesCause =
  | "season" | "economy" | "aging" | "lineup" | "price" | "awareness" | "reputation" | "image" | "family" | "projects" | "luck" | "rival" | "soldOut" | "rivalsSoldOut";

export interface SalesChange {
  cause: SalesCause;
  /** Bei "rival": welche Firma. */
  rival?: string;
  units: number;
}

/** Worin das meistverkaufte Gerät eines Rivalen dem besten eigenen voraus ist. */
export type RivalEdge = "cheaper" | "better" | "newer" | "trusted";

export interface LostTo {
  rival: string;
  units: number;
  device: string;
  price: number;
  edges: RivalEdge[];
}

export interface SegmentAnalysis extends Omit<CustomerFlow, "others"> {
  /** Käufer, die uns kennen und trotzdem woanders kauften, größte zuerst. */
  lost: LostTo[];
  /** Wollten bei uns kaufen, aber es gab keine Geräte mehr. */
  missed: number;
}

export interface SalesAnalysis {
  before: number;
  after: number;
  /** null, wenn es kein Vorquartal zum Vergleich gibt. */
  changes: SalesChange[] | null;
  segments: Record<MarketSegment, SegmentAnalysis>;
  /** Entscheidungen, mit denen die Rivalen in dieses Quartal gegangen sind. */
  moves: Record<string, RivalMove[]>;
  /** Rivalen, bei denen ein Gerät vorzeitig ausverkauft war. */
  soldOutRivals: string[];
  crises: string[];
  /** Krisen, die mit diesem Quartal endeten. */
  endedCrises: string[];
}

/** Nur was der Markt braucht: hält den Spielstand klein. */
export const snapshotOf = ({ year, quarter, firms, demand, seed }: MarketInput): MarketSnapshot => ({
  year, quarter, demand, seed,
  firms: firms.map(f => ({
    ...f,
    devices: f.devices.map(({ id, device: d, stock }) => ({
      id,
      ...(stock !== undefined && { stock }),
      device: {
        cpu: d.cpu, gpu: d.gpu, ram: d.ram, sound: d.sound, accessories: d.accessories,
        ...(d.case && { case: { design: d.case.design, quality: d.case.quality, price: d.case.price } }),
        price: d.price, releaseYear: d.releaseYear, releaseQuarter: d.releaseQuarter,
        family: d.family, familySince: d.familySince,
      } satisfies MarketDevice,
    })),
  })),
});

const firmIn = (s: MarketSnapshot, id: string): MarketFirm | undefined => s.firms.find(f => f.id === id);

const unitsOf = (input: MarketInput): number =>
  Object.values(resolveMarket(input).units[PLAYER_ID])
    .reduce((s, d) => s + d.gamer + d.business + d.workstation, 0);

/** Rundet auf ganze Geräte, ohne dass sich die Summe ändert. */
function roundKeepingSum(values: number[], total: number): number[] {
  const out = values.map(Math.floor);
  const order = values.map((v, i) => ({ i, rest: v - Math.floor(v) })).sort((a, b) => b.rest - a.rest);
  const missing = Math.round(total) - out.reduce((s, v) => s + v, 0);
  for (let k = 0; k < missing; k++) out[order[k % order.length].i]++;
  return out;
}

/** Zerlegt die Veränderung der eigenen Verkäufe vollständig in Ursachen. */
export function explainSales(before: MarketSnapshot, after: MarketSnapshot): SalesChange[] {
  const wanted = [withoutStockLimits(before), withoutStockLimits(after)] as const;
  // Verkäufe mit leeren Regalen nur bei den Rivalen: dazwischen liegen beide Wirkungen.
  const [a, b] = [before, after].map((s, i) => {
    const supplied = unitsOf(withoutStockLimits(s, PLAYER_ID));
    return { gained: supplied - unitsOf(wanted[i]), missed: supplied - unitsOf(s) };
  });
  return [
    ...explainDemand(...wanted),
    { cause: "soldOut" as const, units: a.missed - b.missed },
    { cause: "rivalsSoldOut" as const, units: b.gained - a.gained },
  ]
    .filter(c => c.units !== 0)
    .sort((x, y) => Math.abs(y.units) - Math.abs(x.units));
}

function explainDemand(before: MarketSnapshot, after: MarketSnapshot): SalesChange[] {
  const a = firmIn(before, PLAYER_ID)!, b = firmIn(after, PLAYER_ID)!;
  const delta = () => unitsOf(after) - unitsOf(before);
  // Erster Verkaufsstart oder leeres Regal: Alles andere hätte ohne Gerät nichts bewirkt.
  if (a.devices.length === 0 || b.devices.length === 0) return [{ cause: "lineup", units: delta() }];

  const rivals = [...new Set([...before.firms, ...after.firms].map(f => f.id))].filter(id => id !== PLAYER_ID);
  const own: SalesCause[] = ["season", "economy", "aging", "lineup", "price", "awareness", "reputation", "image", "family", "projects", "luck"];
  const steps = [...own.map(cause => ({ cause, rival: undefined as string | undefined })), ...rivals.map(rival => ({ cause: "rival" as const, rival }))];
  const keyOf = (s: { cause: SalesCause; rival?: string }) => s.rival ?? `#${s.cause}`;

  /** Der Markt, in dem nur die genannten Schritte schon vollzogen sind. */
  const mixed = (done: Set<string>): MarketInput => {
    const from = (cause: SalesCause) => done.has(`#${cause}`) ? after : before;
    const mine = (cause: SalesCause) => done.has(`#${cause}`) ? b : a;
    const priceIn = new Map(mine("price").devices.map(d => [d.id, d.device.price]));
    return {
      year: from("aging").year, quarter: from("aging").quarter,
      buyersAt: { year: from("season").year, quarter: from("season").quarter },
      demand: from("economy").demand, seed: from("luck").seed,
      firms: [
        {
          id: PLAYER_ID, awareness: mine("awareness").awareness, reputation: mine("reputation").reputation, image: mine("image").image, pull: mine("projects").pull, loyalty: mine("family").loyalty,
          devices: mine("lineup").devices.map(({ id, device }) => ({ id, device: { ...device, price: priceIn.get(id) ?? device.price } })),
        },
        ...rivals.flatMap(id => firmIn(done.has(id) ? after : before, id) ?? []),
      ],
    };
  };

  const sum = steps.map(() => 0);
  const start = unitsOf(mixed(new Set()));
  for (const order of [steps.map((_, i) => i), steps.map((_, i) => i).reverse()]) {
    const done = new Set<string>();
    let units = start;
    for (const i of order) {
      done.add(keyOf(steps[i]));
      const next = unitsOf(mixed(done));
      sum[i] += (next - units) / 2;
      units = next;
    }
  }
  return roundKeepingSum(sum, sum.reduce((s, v) => s + v, 0))
    .map((units, i) => ({ ...steps[i], units }));
}

/** Technik zählt erst ab diesem Abstand als Vorsprung (Skala 0..100). */
const NOTICEABLE_APPEAL = 3;
const NOTICEABLE_REPUTATION = 10;

function segmentAnalysis(input: MarketSnapshot, segment: MarketSegment): SegmentAnalysis {
  const { others, ...flow } = customerFlow(input, PLAYER_ID, segment);
  const units = resolveMarket(input).units;
  const bestOf = (id: string) => [...(firmIn(input, id)?.devices ?? [])]
    .sort((x, y) => units[id][y.id][segment] - units[id][x.id][segment])[0];
  const appeal = (d: MarketDevice) => EconomyModel.calculateSegmentAppeal(d, segment, input.year, input.quarter);
  const born = (d: MarketDevice) => d.releaseYear * 4 + d.releaseQuarter;
  const mine = bestOf(PLAYER_ID)?.device;

  const lost = Object.entries(others).filter(([, n]) => n > 0).sort(([, x], [, y]) => y - x).slice(0, 3).map(([rival, n]) => {
    const best = bestOf(rival);
    const edges: RivalEdge[] = [];
    if (mine) {
      if (best.device.price < mine.price) edges.push("cheaper");
      if (appeal(best.device) > appeal(mine) + NOTICEABLE_APPEAL) edges.push("better");
      if (born(best.device) > born(mine)) edges.push("newer");
      if (firmIn(input, rival)!.reputation[segment] > firmIn(input, PLAYER_ID)!.reputation[segment] + NOTICEABLE_REPUTATION) edges.push("trusted");
    }
    return { rival, units: n, device: best.id, price: best.device.price, edges };
  });
  const wanted = resolveMarket(withoutStockLimits(input, PLAYER_ID)).units[PLAYER_ID];
  const total = (devices: typeof wanted) => Object.values(devices).reduce((s, d) => s + d[segment], 0);
  return { ...flow, lost, missed: Math.max(0, total(wanted) - total(units[PLAYER_ID])) };
}

/**
 * Auswertung einer abgeschlossenen Runde. Läuft nach dem Rundenwechsel und nur
 * für die Anzeige; auf das Ergebnis hat sie keinen Einfluss.
 */
export function analyzeSales(stateBefore: any, turn: QuarterTurnResult): SalesAnalysis {
  const before: MarketSnapshot | undefined = stateBefore.marketSnapshot;
  const after: MarketSnapshot = turn.updatedGameState.marketSnapshot;
  const rivals: Competitor[] = stateBefore.competitors ?? [];
  const crises: string[] = turn.quarterResults.activeCrises;
  return {
    before: before ? unitsOf(before) : 0,
    after: unitsOf(after),
    changes: before ? explainSales(before, after) : null,
    segments: Object.fromEntries(MARKET_SEGMENTS.map(s => [s, segmentAnalysis(after, s)])) as Record<MarketSegment, SegmentAnalysis>,
    moves: Object.fromEntries(rivals.filter(r => r.moves?.length).map(r => [r.id, r.moves!])),
    soldOutRivals: turn.updatedCompetitors.filter(c => c.models.some(m => m.soldOut)).map(c => c.id),
    crises,
    endedCrises: ((stateBefore.salesAnalysis?.crises ?? []) as string[]).filter(c => !crises.includes(c)),
  };
}
