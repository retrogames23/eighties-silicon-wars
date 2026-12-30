// ============================================================================
// Production — wie viele Geräte gebaut werden und was mit dem Rest passiert.
//
// Hergestellt und bezahlt wird VOR dem Verkauf, höchstens so viel, wie die Kasse
// zu Beginn des Quartals hergibt. Verkauft wird aus Lager und neuer Produktion.
// Was übrig bleibt, kostet Lagermiete und verliert an Wert, wenn Bauteile
// billiger werden. Reine Funktionen.
// ============================================================================

import type { ComputerModel } from "@/types/ComputerModel";

/** Lagermiete, Versicherung und Schwund je Quartal, als Anteil am Lagerwert. */
export const STORAGE_RATE = 0.1;
/** Was ein Restpostenhändler vom Lagerwert zahlt. */
export const CLEARANCE_RATE = 0.5;

type Stocked = Pick<ComputerModel, "stock" | "stockCost">;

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
  /** Herstellungskosten je Gerät. */
  cost: number;
}

/** Reicht das Geld nicht für alles, wird jede Bestellung im gleichen Verhältnis gekürzt. */
export function affordableProduction(orders: ProductionOrder[], cash: number): Map<string, number> {
  const total = orders.reduce((s, o) => s + o.wanted * o.cost, 0);
  const budget = Math.max(0, cash);
  const share = total <= budget ? 1 : budget / total;
  return new Map(orders.map(o => [o.id, Math.floor(o.wanted * share)]));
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
