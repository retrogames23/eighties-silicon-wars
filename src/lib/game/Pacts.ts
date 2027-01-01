// ============================================================================
// Pacts — Abkommen: Ab 1985 kommt etwa dreimal in zwei Jahren ein Angebot, nie zusammen mit
// der Anfrage eines Großkunden.
//
//   supplier  Ein Chiphersteller gibt Rabatt auf alle Teile. Dafür bekommen neue Geräte
//             sechs Quartale lang nur seine Prozessoren.
//   licence   Ein Rivale möchte deinen Chip: Geld für dich, bessere Geräte für ihn.
//   chip      Ein Rivale bietet dir seinen Chip: gegen eine Abgabe je Gerät oder einen festen
//             Betrag. Lehnst du ab, nimmt ihn ein anderer.
//
// Beantwortet wird im laufenden Quartal, wirksam wird es mit dem nächsten. `pactOutlook` ist die
// eine Schätzung für das Blatt und die automatischen Spieler. Reine Funktionen: gleicher
// Stand, gleiches Angebot.
// ============================================================================

import { bestMarketHardware, customChipName } from "@/lib/game/CustomChips";
import { nextQuarter, quarterIndex } from "@/lib/game/Difficulty";
import { type MarketDevice } from "@/lib/game/Market";
import { marketView } from "@/lib/game/MarketView";
import type { GameState } from "@/lib/game/NewGame";
import { goalOffers, lineupProfit } from "@/lib/game/PriceGoals";
import { quarterRng } from "@/lib/game/rng";
import type { Competitor, CustomChip } from "@/lib/game/types";
import type { ComputerModel } from "@/types/ComputerModel";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

export type PactKind = "supplier" | "licence" | "chip";
export type PactAnswer = "accept" | "more" | "buy" | "decline";
/** Mögliche Antworten, die nächstliegende zuerst. */
export const PACT_ANSWERS: Record<PactKind, PactAnswer[]> = {
  supplier: ["accept", "decline"],
  licence: ["accept", "more", "decline"],
  chip: ["accept", "buy", "decline"],
};

export type MakerId = "zilog" | "motorola" | "amd";
/** Wer Verträge anbietet, von wann bis wann, und welche Prozessoren er baut. AMD fertigt Intels Prozessoren in Lizenz. */
export const MAKERS: Record<MakerId, { cpus: string[]; from: number; to: number }> = {
  zilog: { cpus: ["Zilog Z80"], from: 1985, to: 1986 },
  motorola: { cpus: ["Motorola 68000"], from: 1985, to: 1988 },
  amd: { cpus: ["Intel 8086", "Intel 80286"], from: 1985, to: 1990 },
};

export type PactTerms =
  | { kind: "supplier"; maker: MakerId; discount: number }
  | { kind: "licence"; rival: string; chip: CustomChip; fee: number }
  | { kind: "chip"; rival: string; chip: CustomChip; price: number };
export type PactOffer = PactTerms & { answer?: PactAnswer };

export interface Pacts {
  /** Angebot dieses Quartals. Ohne Antwort gilt es als abgelehnt. */
  offer?: PactOffer;
  /** Laufender Vertrag mit einem Chiphersteller; `left` zählt das laufende Quartal mit. */
  supplier?: { maker: MakerId; discount: number; left: number };
  /** Chips von Rivalen, die du verbauen darfst. */
  chips?: (CustomChip & { from: string })[];
  /** Einmalige Zahlung in diesem Quartal: positiv, was du bekommst, negativ, was du zahlst. */
  payment?: number;
  /** Quartal des letzten Angebots (quarterIndex) und dessen Art. */
  last?: number;
  lastKind?: PactKind;
}

/** Wie ein Angebot ausging. `taker`: der Rivale, der stattdessen zugriff. */
export interface PactOutcome { terms: PactTerms; answer: PactAnswer; agreed: boolean; taker: string | null }

export const FIRST_YEAR = 1985;
/** So lange bindet ein Vertrag, und über diese Zeit rechnet die Schätzung. */
export const TERM = 6;
/** So viele Quartale liegen mindestens zwischen zwei Angeboten. */
const PAUSE = 3;
const LIKELY = 0.85;
/** Mehr verlangen heißt: um diesen Anteil mehr. */
export const MORE = 0.5;
/** Ein Chip ist nur so viele Quartale lang gefragt. */
const CHIP_FRESH = 8;
/** Erst wer so viele Geräte im Quartal verkauft, ist als Partner interessant. */
const MIN_UNITS = 300;

const DISCOUNT: [number, number] = [0.1, 0.15];
/** Lizenzgebühr: Anteil am Jahresumsatz des Rivalen. */
const FEE: [number, number] = [0.004, 0.045];
/** Chip eines Rivalen gegenüber dem besten am Markt: Leistung und Preis; Abgabe als Anteil am Preis deines Geräts. */
const EDGE: [number, number] = [1.1, 1.22], COST: [number, number] = [0.7, 1], ROYALTY: [number, number] = [0.02, 0.07];
/** Der feste Betrag: so viele Quartale Abgabe auf den heutigen Absatz. */
const LUMP: [number, number] = [6, 12];

const roundTo = (n: number) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / step) * step; };
const active = (rivals: Competitor[] | undefined) => (rivals ?? []).filter(r => r.status !== "bankrupt");

// --- Chips und Regal --------------------------------------------------------------

type Shelf = Pick<GameState, "customChips"> & Partial<Pick<GameState, "pacts" | "competitors" | "year" | "quarter">>;

/** Eigene Chips und die, für die eine Lizenz besteht. */
export const usableChips = (g: Shelf): CustomChip[] => [...(g.customChips ?? []), ...(g.pacts?.chips ?? [])];

/** Alle Chips der Partie, auch angebotene und die der Rivalen: Ihre Geräte nennen nur Namen. */
export function knownChips(g: Shelf): CustomChip[] {
  const offer = g.pacts?.offer;
  return [...usableChips(g), ...(g.competitors ?? []).flatMap(c => c.chips ?? []), ...(offer?.kind === "chip" ? [offer.chip] : [])];
}

/** Prozessoren, auf die ein laufender Vertrag neue Geräte festlegt. */
export const boundCpus = (g: Pick<Shelf, "pacts">): string[] | null => g.pacts?.supplier ? MAKERS[g.pacts.supplier.maker].cpus : null;

/** Was neue Geräte heute enthalten können. Was der Vertrag verbietet, ist da, aber gesperrt (`bound`). */
export function partsShelf(g: Shelf & Pick<GameState, "year" | "quarter">): HardwareComponent[] {
  const only = boundCpus(g);
  return HardwareManager.getAvailableComponents(g.year, g.quarter, usableChips(g))
    .map(c => only && c.type === "cpu" && c.available && !only.includes(c.name) ? { ...c, available: false, bound: true } : c);
}

/** Faktor auf alle Teilepreise. */
export const pactParts = (p: Pacts | undefined): number => 1 - (p?.supplier?.discount ?? 0);

// --- Angebote ----------------------------------------------------------------------

type Deals = GameState;

const newest = (g: Pick<Deals, "models">) => g.models.filter(m => m.status === "released").at(-1);
/** Noch gefragt: nicht zu alt und besser als alles am Markt. */
const inDemand = (c: CustomChip, year: number, quarter: number) =>
  (c.type === "gpu" || c.type === "sound") && quarterIndex(year, quarter) - quarterIndex(c.developedYear, c.developedQuarter) < CHIP_FRESH
  && c.performance > bestMarketHardware(c.type, year, quarter).performance;

function newOffer(g: Deals, at: { year: number; quarter: number }): PactTerms | undefined {
  const { year, quarter } = at, sold = g.unitHistory ?? [], device = newest(g);
  const rng = quarterRng("pact", year, quarter, g.seedSalt);
  if (year < FIRST_YEAR || year > 1991 || !device || (sold.at(-1) ?? 0) < MIN_UNITS || rng() > LIKELY) return undefined;
  const between = ([low, high]: [number, number]) => low + rng() * (high - low);
  const choose = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];
  const rivals = active(g.competitors);

  const makers = g.pacts?.supplier ? [] : (Object.keys(MAKERS) as MakerId[]).filter(m => year >= MAKERS[m].from && year <= MAKERS[m].to);
  const taken = new Set(rivals.flatMap(r => r.chips ?? []).map(c => c.id));
  const wanted = (g.customChips ?? []).filter(c => inDemand(c, year, quarter) && !taken.has(c.id));
  const rich = rivals.filter(r => (r.cash ?? 0) > 2 * yearRevenue(r) * FEE[1]);
  // Ein Chip, der nicht besser ist als das, was du schon hast, wäre kein Angebot.
  const edge = between(EDGE);
  const types = (["gpu", "sound"] as const).filter(type => usableChips(g).every(c => c.type !== type || c.performance * 1.05 < bestMarketHardware(type, year, quarter).performance * edge));
  const open: PactKind[] = [
    ...(makers.length > 0 ? ["supplier" as const] : []), ...(wanted.length > 0 && rich.length > 0 ? ["licence" as const] : []), ...(rivals.length > 1 && types.length > 0 ? ["chip" as const] : []),
  ];
  const fresh = open.filter(k => k !== g.pacts?.lastKind), pool = fresh.length > 0 ? fresh : open;
  if (pool.length === 0) return undefined;

  const kind = choose(pool);
  if (kind === "supplier") return { kind, maker: choose(makers), discount: Math.round(between(DISCOUNT) * 100) / 100 };
  if (kind === "licence") {
    const rival = choose(rich);
    return { kind, rival: rival.id, chip: choose(wanted), fee: roundTo(yearRevenue(rival) * between(FEE)) };
  }
  const type = choose(types), market = bestMarketHardware(type, year, quarter);
  const royalty = Math.max(1, Math.round(device.price * between(ROYALTY)));
  const units = sold.slice(-4).reduce((s, n) => s + n, 0) / Math.max(1, sold.slice(-4).length);
  return {
    kind, rival: choose(rivals).id, price: roundTo(royalty * units * between(LUMP)),
    chip: {
      id: `pact-${type}-${year}-${quarter}`, name: customChipName(type, year, knownChips(g).map(c => c.name), rng), type,
      performance: Math.round(market.performance * edge), cost: Math.round(market.cost * between(COST)), royalty,
      developedYear: year, developedQuarter: quarter, exclusiveToPlayer: false,
    },
  };
}
const yearRevenue = (r: Competitor) => (r.revenueHistory ?? []).reduce((s, n) => s + n, 0);

/** Wer den Chip eines Rivalen nimmt, wenn du ihn nicht willst: der stärkste andere. */
export const takerOf = (g: Pick<Deals, "competitors">, rival: string): Competitor | null =>
  active(g.competitors).filter(r => r.id !== rival).sort((a, b) => b.marketShare - a.marketShare)[0] ?? null;

/** Wie wahrscheinlich der Rivale den höheren Preis zahlt: Wer dringend bessere Technik braucht, gibt nach. */
export function moreChance(g: Pick<Deals, "competitors" | "year" | "quarter">, o: Extract<PactTerms, { kind: "licence" }>): number {
  const gain = o.chip.performance / bestMarketHardware(o.chip.type, g.year, g.quarter).performance - 1;
  return Math.round(20 * Math.min(0.75, Math.max(0.2, 0.25 + gain * 1.5))) / 20;
}

// --- Schätzung -----------------------------------------------------------------------

type Device = ComputerModel & MarketDevice;
const withPart = (d: Device, chip: Pick<CustomChip, "type" | "name">): Device =>
  ({ ...d, [chip.type]: HardwareManager.customChipDisplayName(chip) });
/** Das neueste Gerät, als käme es heute heraus. */
const asNew = (g: Deals): Device | null => {
  const d = newest(g);
  return d ? { ...d, releaseYear: g.year, releaseQuarter: g.quarter, lastQuarterPrice: undefined } as Device : null;
};
/** Gewinn je Quartal mit diesem Gerät beim besten Preis, auf dem heutigen Markt. */
const profitOf = (g: Deals, d: Device) => goalOffers(g, d).profit.profit;
/** Dein Gewinn je Quartal, wenn das neueste Gerät eines Rivalen diesen Chip hätte. */
const profitAgainst = (g: Deals, rival: string, chip: CustomChip) => lineupProfit(g, marketView({
  ...g, competitors: g.competitors.map(c => c.id !== rival ? c : {
    ...c, models: c.models.map((m, i) => i > 0 || !m.spec ? m : { ...m, spec: { ...m.spec, [chip.type]: HardwareManager.customChipDisplayName(chip) } }),
  }),
}));

/** Was ein Angebot je Antwort in sechs Quartalen ungefähr bringt, gegenüber gar keinem Angebot, gerechnet auf dem heutigen Markt. */
export function pactOutlook(g: Deals, o: PactTerms) {
  HardwareManager.setCustomChips(knownChips(g));
  const units = g.unitHistory?.at(-1) ?? 0, device = asNew(g);
  const zero = { saving: 0, lag: 0, harm: 0, edge: 0, duty: 0 };
  if (o.kind === "supplier") {
    const shelf = HardwareManager.getAvailableComponents(g.year, g.quarter, []).filter(c => c.type === "cpu" && c.available).sort((a, b) => b.performance - a.performance);
    const bound = shelf.find(c => MAKERS[o.maker].cpus.includes(c.name));
    /** Teile je Gerät, zu den Preisen dieses Quartals. */
    const material = device ? HardwareManager.calculateModelCost({ ...device, sound: device.sound ?? "" }, g.year, g.quarter) * 1.08 : 0;
    const saving = Math.round(o.discount * material * units * TERM);
    const best = device ? Math.max(...shelf.map(c => profitOf(g, { ...device, cpu: c.name }))) : 0;
    const with_ = device && bound ? profitOf(g, { ...device, cpu: bound.name }) : 0;
    // Gebunden sind nur neue Geräte: Im Schnitt steht eines die halbe Laufzeit im Handel.
    const lag = Math.round(Math.max(0, best - with_) * TERM / 2);
    return { ...zero, saving, lag, chance: 0, accept: saving - lag, more: 0, buy: 0, decline: 0 };
  }
  if (o.kind === "licence") {
    const harm = Math.round(Math.max(0, lineupProfit(g, marketView(g)) - profitAgainst(g, o.rival, o.chip)) * TERM);
    return { ...zero, harm, chance: moreChance(g, o), accept: o.fee - harm, more: raisedFee(o) - harm, buy: 0, decline: 0 };
  }
  const taker = takerOf(g, o.rival), free = { ...o.chip, royalty: 0 };
  const with_ = (chip: CustomChip) => {
    HardwareManager.setCustomChips([...usableChips(g), chip]);
    const profit = device ? profitOf(g, withPart(device, chip)) : 0;
    HardwareManager.setCustomChips(knownChips(g));
    return profit;
  };
  // Verglichen wird mit dem Besten, was heute ohnehin im Regal liegt.
  const shelf = partsShelf(g).filter(c => c.type === o.chip.type && c.available).sort((a, b) => b.performance - a.performance)[0];
  const today = device ? Math.max(profitOf(g, device), shelf ? profitOf(g, { ...device, [o.chip.type]: shelf.name }) : 0) : 0;
  const edge = Math.round((with_(free) - today) * TERM), paying = Math.round((with_(o.chip) - today) * TERM);
  const harm = taker ? Math.round(Math.max(0, lineupProfit(g, marketView(g)) - profitAgainst(g, taker.id, o.chip)) * TERM) : 0;
  return { ...zero, harm, edge, duty: Math.max(0, edge - paying), chance: 0, accept: paying, more: 0, buy: edge - o.price, decline: -harm };
}
export type PactOutlook = ReturnType<typeof pactOutlook>;

export const raisedFee = (o: Extract<PactTerms, { kind: "licence" }>): number => roundTo(o.fee * (1 + MORE));

export const answerPact = <T extends Pick<GameState, "pacts">>(g: T, answer: PactAnswer | undefined): T =>
  g.pacts?.offer ? { ...g, pacts: { ...g.pacts, offer: { ...g.pacts.offer, answer } } } : g;

// --- Quartalsende -----------------------------------------------------------------------

/** Abgaben dieses Quartals: je gebautem Gerät mit einem fremden Chip, nach Empfänger. */
export function royalties(g: Pick<Deals, "pacts">, built: { gpu?: string; sound?: string; units: number }[]): Map<string, number> {
  const due = new Map<string, number>();
  for (const chip of g.pacts?.chips ?? []) {
    const name = HardwareManager.customChipDisplayName(chip);
    const units = built.filter(b => b[chip.type as "gpu" | "sound"] === name).reduce((s, b) => s + b.units, 0);
    if (chip.royalty && units > 0) due.set(chip.from, (due.get(chip.from) ?? 0) + Math.round(units * chip.royalty));
  }
  return due;
}

/**
 * Entscheidet das Angebot dieses Quartals und stellt das nächste. `busy`: Ein Großkunde fragt schon an.
 * `gifts`: was Rivalen dadurch bekommen oder zahlen, samt ihren neuen Chips.
 */
export function advancePacts(g: Deals, busy: boolean) {
  const now = quarterIndex(g.year, g.quarter), next = nextQuarter(g.year, g.quarter);
  const { offer, last, lastKind, supplier, chips } = g.pacts ?? {};
  let outcome: PactOutcome | null = null, payment = 0, signed: Pacts["supplier"], licensed = chips;
  const gifts: { rival: string; amount: number; chip?: CustomChip; once?: boolean }[] = [];
  if (offer) {
    const { answer = "decline", ...terms } = offer as PactOffer;
    const agreed = answer === "more" && terms.kind === "licence"
      ? quarterRng("pactMore", g.year, g.quarter, g.seedSalt)() < moreChance(g, terms)
      : answer !== "decline";
    const taker = terms.kind === "chip" && !agreed ? takerOf(g, terms.rival) : null;
    if (agreed && terms.kind === "supplier") signed = { maker: terms.maker, discount: terms.discount, left: TERM };
    if (agreed && terms.kind === "licence") {
      payment = answer === "more" ? raisedFee(terms) : terms.fee;
      gifts.push({ rival: terms.rival, amount: -payment, chip: terms.chip });
    }
    if (agreed && terms.kind === "chip") {
      payment = answer === "buy" ? -terms.price : 0;
      if (payment < 0) gifts.push({ rival: terms.rival, amount: -payment, once: true });
      licensed = [...(chips ?? []), { ...terms.chip, from: terms.rival, ...(answer === "buy" && { royalty: 0 }) }];
    }
    if (taker && terms.kind === "chip") gifts.push({ rival: taker.id, amount: 0, chip: { ...terms.chip, royalty: 0 } });
    outcome = { terms: terms as PactTerms, answer, agreed, taker: taker?.id ?? null };
  }
  const running = signed ?? (supplier && supplier.left > 1 ? { ...supplier, left: supplier.left - 1 } : undefined);
  const state: Pacts = { ...(running && { supplier: running }), ...(licensed && { chips: licensed }), ...(payment !== 0 && { payment }), last, lastKind };
  const fresh = !busy && now + 1 - (last ?? -PAUSE) >= PAUSE ? newOffer({ ...g, pacts: state }, next) : undefined;
  return {
    pacts: fresh ? { ...state, offer: fresh, last: now + 1, lastKind: fresh.kind } : state,
    outcome, gifts, /** Ein Vertrag, der mit diesem Quartal endet. */ ended: !signed && supplier?.left === 1 ? supplier.maker : null,
  };
}

/** Trägt den Rivalen ein, was ein Abkommen ihnen bringt. */
export const withGifts = (rivals: Competitor[], gifts: { rival: string; amount: number; chip?: CustomChip; once?: boolean }[]): Competitor[] =>
  gifts.length === 0 ? rivals : rivals.map(r => {
    const mine = r.status === "bankrupt" ? [] : gifts.filter(x => x.rival === r.id);
    if (mine.length === 0) return r;
    const chips = mine.flatMap(x => x.chip ? [x.chip] : []);
    const once = mine.reduce((s, x) => s + (x.once ? x.amount : 0), 0);
    return { ...r, deals: (r.deals ?? 0) + mine.reduce((s, x) => s + x.amount, 0), ...(once > 0 && { dealsOnce: once }), ...(chips.length > 0 && { chips: [...(r.chips ?? []), ...chips] }) };
  });
