// ============================================================================
// Production — wie viele Geräte gebaut werden und was mit dem Rest passiert.
//
// Hergestellt und bezahlt wird VOR dem Verkauf, höchstens so viel, wie Kasse,
// Betriebskredit, Kapazität (Capacity.ts) und Bauteile (Supply.ts) zu Beginn des Quartals hergeben. Verkauft wird aus Lager und neuer Produktion.
// Was übrig bleibt, kostet Lagermiete und verliert an Wert, wenn Bauteile
// billiger werden. Reine Funktionen.
// ============================================================================

import type { ComputerModel } from "@/types/ComputerModel";
import { CONTRACT_SURCHARGE } from "@/lib/game/Capacity";

/** Lagermiete, Versicherung und Schwund je Quartal, als Anteil am Lagerwert. */
export const STORAGE_RATE = 0.1;
/** Was ein Restpostenhändler vom Lagerwert zahlt. */
export const CLEARANCE_RATE = 0.5;

type Stocked = { stock?: number; stockCost?: number };

export const stockOf = (m: Stocked): number => m.stock ?? 0;

/** Lagerwert zu Herstellungskosten (nie mehr, als die Herstellung heute kosten würde). */
export const stockValue = (models: Stocked[] | undefined): number =>
  Math.round((models ?? []).reduce((s, m) => s + stockOf(m) * (m.stockCost ?? 0), 0));

/** Erlös, wenn das Lager sofort an einen Restpostenhändler geht. */
export const clearanceValue = (models: Stocked[] | undefined): number => Math.round(stockValue(models) * CLEARANCE_RATE);

/** Empfohlene Menge: erwartete Nachfrage bei mittlerem Zufall, abzüglich Lager. */
export const recommendQuantity = (expectedDemand: number, stock: number): number => Math.max(0, Math.ceil(expectedDemand) - stock);

export interface ProductionOrder {
  id: string;
  /** Gewünschte Stückzahl. */
  wanted: number;
  /** Davon fest zugesagt: wird vor allem anderen gebaut. */
  promised?: number;
  /** Bauteilkosten je Gerät zum Listenpreis. */
  material: number;
}

export interface ProductionPlan {
  units: Map<string, number>;
  /** Anteil, den der Auftragsfertiger baut (0..1); er nimmt CONTRACT_SURCHARGE. */
  contractShare: number;
  /** Woran es liegt, wenn nicht alles Bestellte gebaut wird. */
  limitedBy: "cash" | "capacity" | "parts" | null;
  /** Durchschnittlicher Preisindex der Bauteile (siehe Supply.ts). */
  partsIndex: number;
}

/** Herstellungskosten je Gerät bei diesem Anteil des Auftragsfertigers. */
export const unitCostAt = (material: number, contractShare: number): number => material * (1 + CONTRACT_SURCHARGE * contractShare);

/**
 * Was gebaut wird. Reichen Geld, Plätze oder Teile nicht, wird jede Bestellung im
 * gleichen Verhältnis gekürzt, Zugesagtes zuletzt. Eigene Linien (`lineUnits`) sind zuerst ausgelastet.
 */
export function planProduction(
  orders: ProductionOrder[], budget: number, capacity: { units: number; lineUnits: number },
  parts: { units: number; indexAt: (units: number) => number } = { units: Infinity, indexAt: () => 1 },
): ProductionPlan {
  const wanted = orders.reduce((s, o) => s + o.wanted, 0);
  const promised = orders.reduce((s, o) => s + (o.promised ?? 0), 0);
  const contractShareOf = (built: number) => built > 0 ? Math.max(0, 1 - capacity.lineUnits / built) : capacity.lineUnits > 0 ? 0 : 1;
  // Maß der Kürzung: bis 0 wird nur Zugesagtes gebaut (−1: nichts), ab 0 auch der Rest (1: alles).
  const build = (level: number) => {
    const first = Math.min(1, 1 + level), rest = Math.max(0, level);
    const units = new Map(orders.map(o => {
      const fixed = o.promised ?? 0;
      return [o.id, Math.floor(fixed * first + 1e-9) + Math.floor((o.wanted - fixed) * rest + 1e-9)];
    }));
    const built = [...units.values()].reduce((s, n) => s + n, 0);
    const contractShare = contractShareOf(built), partsIndex = parts.indexAt(built);
    const cost = orders.reduce((s, o) => s + units.get(o.id)! * unitCostAt(o.material * partsIndex, contractShare), 0);
    return { units, contractShare, partsIndex, cost };
  };
  const limit = Math.min(capacity.units, parts.units);
  const most = limit >= wanted ? 1 : limit >= promised ? (limit - promised) / (wanted - promised) : limit / promised - 1;
  let plan = build(most);
  const money = Math.max(0, budget);
  const short = plan.cost > money + 1e-6;
  if (short) {
    // Aufschlag und Vertragspreis hängen an der Stückzahl: das größte bezahlbare Maß suchen.
    let low = promised > 0 ? -1 : 0, high = most;
    plan = build(low);
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2, tried = build(middle);
      if (tried.cost <= money + 1e-6) { low = middle; plan = tried; } else high = middle;
    }
  }
  return {
    units: plan.units, contractShare: plan.contractShare, partsIndex: plan.partsIndex,
    limitedBy: short ? "cash" : most >= 1 ? null : parts.units < capacity.units ? "parts" : "capacity",
  };
}

/** Lager eines Geräts nach dem Quartal. */
export function settleStock(input: { stock: number; stockCost: number; produced: number; cost: number; sold: number }) {
  const { stock, stockCost, produced, cost, sold } = input;
  const available = stock + produced;
  const averageCost = available > 0 ? (stock * stockCost + produced * cost) / available : cost;
  const left = available - sold;
  // Ein Lager ist nie mehr wert, als dieselben Geräte heute neu kosten würden.
  const nextCost = Math.min(averageCost, cost);
  return { averageCost, left, stockCost: left > 0 ? nextCost : 0, writeDown: left * (averageCost - nextCost), storage: left * nextCost * STORAGE_RATE };
}

/** Eingegebene Stückzahl, null bei unbrauchbarer Eingabe. */
export function parseQuantity(text: string): number | null {
  const n = Number(text);
  return text.trim() !== "" && Number.isInteger(n) && n >= 0 ? n : null;
}

/** Bestellte Menge für dieses Quartal; null heißt: nach Empfehlung. */
export function withProduction(models: ComputerModel[], id: string, quantity: number | null): ComputerModel[] {
  return models.map(m => m.id === id ? { ...m, productionPlan: quantity ?? undefined } : m);
}

interface StockState { company: { cash: number }; models: ComputerModel[]; clearanceIncome?: number }

/** Verkauft das ganze Lager eines Geräts sofort an einen Restpostenhändler. */
export function clearStock<T extends StockState>(state: T, id: string): T {
  const income = clearanceValue(state.models.filter(m => m.id === id));
  return {
    ...state,
    company: { ...state.company, cash: state.company.cash + income },
    clearanceIncome: (state.clearanceIncome ?? 0) + income,
    models: state.models.map(m => m.id !== id ? m : {
      ...m, stock: 0, stockCost: 0,
      lifetimeRevenue: (m.lifetimeRevenue ?? 0) + income,
      lifetimeProfit: (m.lifetimeProfit ?? 0) + income - stockValue([m]),
    }),
  };
}

/** Nimmt ein Gerät vom Markt; Restbestände gehen an den Restpostenhändler. */
export function discontinue<T extends StockState>(state: T, id: string): T {
  const cleared = clearStock(state, id);
  return { ...cleared, models: cleared.models.map(m => m.id === id ? { ...m, status: "discontinued" as const } : m) };
}
