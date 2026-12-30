// ============================================================================
// Capacity — wie viele Geräte eine Firma im Quartal bauen kann.
//
//   Auftragsfertiger: Plätze werden ein Quartal im Voraus reserviert und kosten
//   auch leer. Er nimmt einen Aufschlag je Gerät und wächst nur schrittweise mit.
//   Eigene Montage: teuer zu bauen, kostet jedes Quartal, spart dafür Aufschlag
//   und Reservierung. Gebaut wird immer zuerst auf den eigenen Linien.
//
// Dieselben Regeln für den Spieler und alle Rivalen. Reine Funktionen.
// ============================================================================

import { investorsApprove } from "@/lib/game/Shareholders";
import type { VcRound } from "@/types/financing";
import { EconomyModel } from "@/components/EconomyModel";

/** Kleinserie: So viele Plätze hat jede Firma ohne Reservierungsgebühr. */
export const FREE_SLOTS = 1000;
/** Gebühr je weiterem Platz und Quartal (1983er $), auch wenn er leer bleibt. */
export const SLOT_FEE = 15;
/** Der Fertiger stellt höchstens dieses Vielfache der größten Reservierung des letzten Jahres bereit. */
export const BOOKING_GROWTH = 2;
/** Die Empfehlung reserviert etwas mehr, als voraussichtlich verkauft wird. */
export const CAPACITY_RESERVE = 1.2;
/** Aufschlag des Fertigers auf die Bauteilkosten. Auf eigenen Linien entfällt er. */
export const CONTRACT_SURCHARGE = 0.08;
/** Eine eigene Montagelinie (Beträge in 1983er $). */
export const LINE = { units: 2500, cost: 1_200_000, buildQuarters: 2, upkeep: 60_000 };

const HISTORY_QUARTERS = 4;

export interface Capacity {
  /** Reservierte Plätze in diesem Quartal. */
  contract: number;
  /** Reservierungen der Quartale davor, neueste zuletzt. */
  history: number[];
  lines: number;
  /** Bauzeit in Quartalen, die jeder Linie im Bau noch fehlt. */
  building: number[];
}

export const newCapacity = (contract = FREE_SLOTS): Capacity =>
  ({ contract: Math.max(FREE_SLOTS, Math.ceil(contract)), history: [], lines: 0, building: [] });

export const lineUnits = (c: Capacity): number => c.lines * LINE.units;
export const capacityUnits = (c: Capacity): number => c.contract + lineUnits(c);
/** So viele Plätze gibt der Fertiger fürs nächste Quartal höchstens her. */
export const bookingLimit = (c: Capacity): number => BOOKING_GROWTH * Math.max(c.contract, ...c.history);
/** Eigene Linien, die im nächsten Quartal stehen. */
export const linesNext = (c: Capacity): number => c.lines + c.building.filter(q => q <= 1).length;

export const clampBooking = (c: Capacity, slots: number): number =>
  Math.round(Math.min(bookingLimit(c), Math.max(FREE_SLOTS, slots)));

/**
 * Reservierung, die zum erwarteten Absatz des nächsten Quartals passt — aber nie
 * mehr Plätze, als die Firma Geräte bezahlen könnte.
 */
export const recommendBooking = (c: Capacity, expectedDemand: number, affordableUnits: number): number =>
  clampBooking(c, Math.ceil(Math.min(expectedDemand * CAPACITY_RESERVE, Math.max(0, affordableUnits))) - linesNext(c) * LINE.units);

/** So viele Geräte lassen sich mit Kasse, Betriebskredit und den Einnahmen bis dahin bezahlen. */
export const affordableUnits = (funds: number, material: number): number =>
  material > 0 ? funds / (material * (1 + CONTRACT_SURCHARGE)) : Infinity;

export const lineCost = (year: number): number => Math.round(LINE.cost * EconomyModel.getInflationFactor(year));
export const lineUpkeep = (year: number): number => Math.round(LINE.upkeep * EconomyModel.getInflationFactor(year));
export const slotFee = (year: number): number => SLOT_FEE * EconomyModel.getInflationFactor(year);
export const reservationCost = (slots: number, year: number): number => Math.round(Math.max(0, slots - FREE_SLOTS) * slotFee(year));

/** Was die Kapazität dieses Quartal kostet, ob sie genutzt wird oder nicht. */
export function capacityCosts(c: Capacity, year: number) {
  const reservation = reservationCost(c.contract, year);
  const upkeep = c.lines * lineUpkeep(year);
  const construction = Math.round(c.building.length * lineCost(year) / LINE.buildQuarters);
  return { reservation, upkeep, construction, total: reservation + upkeep + construction };
}

/** Nächstes Quartal: Die Reservierung gilt, Baustellen kommen voran. */
export function advanceCapacity(c: Capacity, booking: number): Capacity {
  return {
    contract: clampBooking(c, booking),
    history: [...c.history, c.contract].slice(1 - HISTORY_QUARTERS),
    lines: linesNext(c),
    building: c.building.filter(q => q > 1).map(q => q - 1),
  };
}

/**
 * Lohnt sich eine weitere Linie? Quartale, bis sie ihren Preis eingespielt hat,
 * wenn der Absatz so bleibt wie zuletzt; null: nie.
 */
export function linePayback(c: Capacity, recentUnits: number[], material: number, year: number): number | null {
  const own = (c.lines + c.building.length) * LINE.units;
  const last = recentUnits.slice(-HISTORY_QUARTERS);
  if (last.length === 0) return null;
  const used = last.reduce((s, u) => s + Math.min(LINE.units, Math.max(0, u - own)), 0) / last.length;
  const saved = used * (material * CONTRACT_SURCHARGE + slotFee(year)) - lineUpkeep(year);
  return saved > 0 ? Math.ceil(lineCost(year) / saved) : null;
}

// --- Entscheidungen des Spielers ---------------------------------------------

export interface CapacityState {
  year: number;
  company: { cash: number };
  capacity?: Capacity;
  vcRounds?: VcRound[];
  /** Reservierung fürs nächste Quartal; ohne Angabe gilt die Empfehlung. */
  capacityPlan?: number;
  unitHistory?: number[];
}

/** Spielstände von früher steigen mit genug Plätzen ein. */
export const capacityOf = (g: Pick<CapacityState, "capacity" | "unitHistory">): Capacity =>
  g.capacity ?? newCapacity(2 * Math.max(0, ...(g.unitHistory ?? [])));

export const withBooking = <T extends CapacityState>(g: T, slots: number | null): T =>
  ({ ...g, capacityPlan: slots === null ? undefined : clampBooking(capacityOf(g), slots) });

export const canOrderLine = (g: CapacityState): boolean => g.company.cash >= lineCost(g.year) && investorsApprove(g.vcRounds);

export function orderLine<T extends CapacityState>(g: T): T {
  if (!canOrderLine(g)) return g;
  const c = capacityOf(g);
  return { ...g, capacity: { ...c, building: [...c.building, LINE.buildQuarters] } };
}

/** Nimmt einen Bauauftrag zurück, solange noch nichts bezahlt ist. */
export function cancelLine<T extends CapacityState>(g: T): T {
  const c = capacityOf(g), i = c.building.lastIndexOf(LINE.buildQuarters);
  return i < 0 ? g : { ...g, capacity: { ...c, building: c.building.filter((_, k) => k !== i) } };
}

/** Schließt eine Linie. Der Bau ist verloren, die laufenden Kosten entfallen. */
export function closeLine<T extends CapacityState>(g: T): T {
  const c = capacityOf(g);
  return c.lines === 0 ? g : { ...g, capacity: { ...c, lines: c.lines - 1 } };
}
