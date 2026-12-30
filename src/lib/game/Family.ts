// ============================================================================
// Family — Produktfamilien: Geräte, die zueinander passen.
//
//   Stammkunden: Wer ein Gerät der Familie besitzt, kauft irgendwann ein neues.
//                Seine Programme und sein Zubehör passen nur in derselben Familie,
//                deshalb zieht ihn deren nächstes Gerät stärker an.
//   Altlasten:   Ein Nachfolger muss zum ersten Gerät der Familie passen. Je älter
//                das ist, desto mehr bremst es neue Technik.
//   Entwicklung: Nachfolger sind billiger als ein Neuanfang.
//
// Eine Familie lohnt sich deshalb jahrelang, aber nicht ewig. Dieselben Regeln
// gelten für den Spieler und alle Rivalen. Reine Funktionen ohne Zufall.
// ============================================================================

import { quarterIndex } from "@/lib/game/Difficulty";

type Segment = "gamer" | "business" | "workstation";
type PerSegment = Record<Segment, number>;
const SEGMENTS: Segment[] = ["gamer", "business", "workstation"];

/** Benutzte Geräte je Familie und Zielgruppe. */
export type Owners = Record<string, PerSegment>;
/** Anteil der Käufer (0..1), die schon ein Gerät der Familie besitzen, je Familie und Zielgruppe. */
export type Loyalty = Record<string, PerSegment>;

/** So viel kostet die Entwicklung eines Nachfolgers gegenüber einem Neuanfang. */
export const SUCCESSOR_COST = 0.65;
/** Anteil der Geräte, die in einem Quartal ausgemustert werden. */
const SCRAPPED = 1 / 12;
/** Anteil der Besitzer, die in einem Quartal ein neues Gerät suchen. */
const RETURNING = 1 / 8;
/** Um so viel stärker zieht die eigene Familie einen Besitzer an. Büros hängen mehr an ihren Programmen. */
const LOYALTY: PerSegment = { gamer: 6, business: 9, workstation: 9 };
/** Mehr als dieser Anteil der Käufer sind nie Besitzer derselben Familie. */
const MAX_SHARE = 0.4;
/** So viele Jahre bremst das erste Gerät noch nicht; danach wächst die Bremse mit dem Quadrat der Zeit. */
const DRAG_FREE_YEARS = 1.5;
const DRAG = 0.02;

/** Was ein Gerät über seine Familie weiß. Ohne Angabe ist es selbst das erste seiner Familie. */
export interface FamilyMember {
  family?: string;
  /** Quartal (quarterIndex), in dem das erste Gerät der Familie erschien. */
  familySince?: number;
}

/** Nutzen-Abzug eines Geräts, das zu einer alten Familie passen muss. */
export function familyDrag(d: FamilyMember & { releaseYear: number; releaseQuarter: number }): number {
  if (d.familySince === undefined) return 0;
  const years = (quarterIndex(d.releaseYear, d.releaseQuarter) - d.familySince) / 4;
  return DRAG * Math.max(0, years - DRAG_FREE_YEARS) ** 2;
}

/** Nutzen-Zuschlag durch Stammkunden: `share` der Käufer besitzt schon ein Gerät der Familie. */
export const loyaltyBonus = (segment: Segment, share = 0): number => Math.log(1 + share * LOYALTY[segment]);

/** Welcher Teil der Käufer (`buyers`: übliche Zahl je Quartal) schon ein Gerät der Familie besitzt. */
export function loyaltyOf(owners: Owners | undefined, buyers: PerSegment): Loyalty {
  return Object.fromEntries(Object.entries(owners ?? {}).map(([family, n]) => [family, Object.fromEntries(
    SEGMENTS.map(s => [s, buyers[s] > 0 ? Math.min(MAX_SHARE, n[s] * RETURNING / buyers[s]) : 0])) as PerSegment]));
}

/** Besitzer nach einem Quartal: einige Geräte werden ausgemustert, die verkauften kommen dazu. */
export function advanceOwners(owners: Owners | undefined, sales: { family: string; units: PerSegment }[]): Owners {
  const next: Owners = {};
  for (const [family, n] of Object.entries(owners ?? {})) {
    next[family] = Object.fromEntries(SEGMENTS.map(s => [s, Math.floor(n[s] * (1 - SCRAPPED))])) as PerSegment;
  }
  for (const { family, units } of sales) {
    next[family] ??= { gamer: 0, business: 0, workstation: 0 };
    for (const s of SEGMENTS) next[family][s] += units[s];
  }
  return Object.fromEntries(Object.entries(next)
    .map(([family, n]) => [family, Object.fromEntries(SEGMENTS.map(s => [s, n[s]])) as PerSegment] as const)
    .filter(([, n]) => SEGMENTS.some(s => n[s] > 0)));
}

interface Launched extends FamilyMember {
  id: string;
  name: string;
  status: string;
  revision?: number;
  releaseYear: number;
  releaseQuarter: number;
}

export const familyOf = (m: { id: string } & FamilyMember): string => m.family ?? m.id;
const sinceOf = (m: Launched) => m.familySince ?? quarterIndex(m.releaseYear, m.releaseQuarter);

/** Angaben für ein weiteres Gerät dieser Familie. */
export function joinFamily(models: Launched[], family: string): { family: string; familySince: number; revision: number } | null {
  const members = models.filter(m => familyOf(m) === family);
  const launched = members.filter(m => m.status !== "development");
  if (launched.length === 0) return null;
  return {
    family,
    familySince: Math.min(...launched.map(sinceOf)),
    revision: Math.max(...members.map(m => m.revision ?? 1)) + 1,
  };
}

export interface FamilyOutlook {
  id: string;
  /** Name des ersten Geräts. */
  name: string;
  /** Jüngstes Gerät der Familie. */
  latest: string;
  generation: number;
  owners: number;
  /** Anteil der Käufer in den bisherigen Zielgruppen, die schon ein Gerät besitzen. */
  share: number;
  /** Wirkung auf die Zugkraft eines Nachfolgers gegenüber einem Neuanfang (0,1 = 10 % mehr). */
  loyalty: number;
  drag: number;
  total: number;
}

/** Was ein Nachfolger jeder Familie bringen würde, wenn er in diesem Quartal erschiene. Beste zuerst. */
export function familyOutlook(models: Launched[], owners: Owners | undefined, buyers: PerSegment, year: number, quarter: number): FamilyOutlook[] {
  const loyalty = loyaltyOf(owners, buyers);
  return [...new Set(models.map(familyOf))].flatMap(id => {
    const next = joinFamily(models, id);
    if (!next) return [];
    const members = models.filter(m => familyOf(m) === id);
    const mine = owners?.[id];
    const total = mine ? SEGMENTS.reduce((s, seg) => s + mine[seg], 0) : 0;
    const average = (value: (seg: Segment) => number) =>
      total > 0 ? SEGMENTS.reduce((s, seg) => s + value(seg) * mine![seg], 0) / total : 0;
    const bonus = average(seg => Math.exp(loyaltyBonus(seg, loyalty[id]?.[seg])) - 1);
    const drag = Math.exp(-familyDrag({ ...next, releaseYear: year, releaseQuarter: quarter })) - 1;
    return [{
      id, name: members.find(m => m.id === id)?.name ?? members[0].name, latest: members.at(-1)!.name,
      generation: next.revision - 1, owners: total, share: average(seg => loyalty[id]?.[seg] ?? 0),
      loyalty: bonus, drag, total: (1 + bonus) * (1 + drag) - 1,
    }];
  }).sort((a, b) => b.total - a.total);
}

/** Rat: die Familie, deren Nachfolger mehr zieht als ein Neuanfang, sonst null. */
export const adviseFamily = (outlook: FamilyOutlook[]): string | null => outlook[0]?.total >= 0 ? outlook[0].id : null;
