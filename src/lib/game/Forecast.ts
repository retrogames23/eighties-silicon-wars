// ============================================================================
// Forecast — was im nächsten Quartal herauskommt, wenn man jetzt weiterklickt.
//
// Kein eigenes Modell: Die Prognose spielt das echte Quartal durch, mit mittlerem
// Zufall sowie mit dem ungünstigsten und dem günstigsten.
// Alles andere (Rivalen, Konjunktur, Kosten) steht zu Beginn des Quartals fest.
// Der tatsächliche Zufall des Quartals wird dabei nicht verraten.
// ============================================================================

import type { OrderResult } from "@/lib/game/BigOrders";
import type { Capacity, capacityCosts } from "@/lib/game/Capacity";
import type { ContractAdvice, PartsMarket, SupplyContract } from "@/lib/game/Supply";
import { GameMechanics } from "@/lib/game/GameMechanics";
import { LUCK_RANGE, PLAYER_ID } from "@/lib/game/Market";

export interface Range {
  low: number;
  expected: number;
  high: number;
}

export interface Forecast {
  year: number;
  quarter: number;
  units: Range;
  revenue: Range;
  /** Veränderung der Kasse. */
  cashFlow: Range;
  /** Kasse am Quartalsende, ohne einen möglichen Notkredit. */
  cash: Range;
  models: {
    id: string; name: string; units: Range;
    /** Lager zu Beginn, Empfehlung, Bestellung und was davon bezahlbar ist. */
    stock: number; recommended: number; wanted: number; produced: number;
    /** Herstellungskosten je Gerät. */
    cost: number;
    /** So viele Geräte bleiben übrig bzw. so viele Käufer gehen leer aus. */
    left: Range; missed: Range;
  }[];
  /** Kosten der Produktion zu Beginn, was sie begrenzt und was der Betriebskredit beisteuert. */
  production: {
    cost: number; limitedBy: "cash" | "capacity" | "parts" | null;
    credit: { limit: number; rate: number; drawn: number; interest: number };
  };
  /** Kapazität in diesem Quartal; Reservierung, Empfehlung und Obergrenze fürs nächste. */
  capacity: {
    now: Capacity; units: number; ordered: number; used: number;
    cost: ReturnType<typeof capacityCosts>;
    booking: number; recommended: number; limit: number;
    /** Nächstes Quartal: erwarteter Absatz am Markt, Teile je Gerät und das Geld für die Fertigung. */
    next: { units: number; material: number; funds: number };
    /** Quartale, bis sich eine weitere eigene Linie bezahlt macht; null: nie. */
    payback: number | null;
  };
  /** Teilemarkt, laufender Vertrag und das Angebot fürs nächste Jahr. */
  supply: {
    market: PartsMarket; contract: SupplyContract | null; shortfall: number;
    /** Preisindex dieser Produktion; `costFactor` mit eigener Chipfabrik. */
    index: number; costFactor: number;
    /** Für so viele Geräte gibt es Teile. */
    available: number;
    /** Dasselbe im nächsten Quartal, mit dem dann gültigen Vertrag und angekündigten Preisen. */
    next: { available: number; costFactor: number };
    offer: number; advice: ContractAdvice | null; canSign: boolean;
    /** Teile je Gerät zum Listenpreis. */
    material: number;
    /** Vertragsmenge, die nächstes Quartal beginnt. */
    signed: number | null; recommended: number; limit: number;
  };
  /** Großauftrag, der in diesem Quartal geliefert wird. */
  bigOrder: OrderResult | null;
  /** Laufende Krisen (Schlüssel aus dem Krisenkalender). */
  crises: string[];
  /** Deren Wirkung auf Nachfrage, Bauteilpreise und Zuteilung (−0,15 = 15 % weniger). */
  crisisEffect: { demand: number; parts: number; supply: number };
  /** Pleite (oder Notkredit): sicher, möglich oder ausgeschlossen. */
  failure: "none" | "possible" | "certain";
}

/** null, wenn die Partie schon zu Ende ist. */
export async function forecastQuarter(gameState: any): Promise<Forecast | null> {
  const run = async (own: number, others: number) =>
    (await GameMechanics.processQuarterTurn(gameState, undefined, { luck: id => id === PLAYER_ID ? own : others })).quarterResults;
  const expected = await run(1, 1);
  if (!expected) return null;
  // Rivalen mit viel Glück sind früher ausverkauft, und das hilft uns. Deshalb gehört
  // zu eigenem Pech und Glück mehr als ein Fall auf ihrer Seite.
  const [bad, good] = [1 - LUCK_RANGE, 1 + LUCK_RANGE];
  const runs = [expected, await run(bad, good), await run(bad, 1), await run(bad, bad), await run(good, bad), await run(good, good)];

  const range = (value: (r: any) => number): Range => {
    const values = runs.map(value);
    return { low: Math.min(...values), expected: values[0], high: Math.max(...values) };
  };
  const failed = runs.filter(r => r.bankruptcy || r.emergencyLoanGranted).length;
  return {
    year: gameState.year, quarter: gameState.quarter,
    units: range(r => r.totalUnitsSold),
    revenue: range(r => r.totalRevenue),
    cashFlow: range(r => r.netCashFlow),
    cash: range(r => gameState.company.cash + r.netCashFlow),
    models: expected.modelResults.map((m: any, i: number) => ({
      id: m.modelId, name: m.modelName, units: range(r => r.modelResults[i].unitsSold),
      stock: m.stockBefore, recommended: m.recommended, wanted: m.wanted, produced: m.produced, cost: m.productionCost,
      left: range(r => r.modelResults[i].stock), missed: range(r => r.modelResults[i].missed),
    })),
    production: expected.production,
    capacity: expected.capacity,
    supply: expected.supply,
    bigOrder: expected.bigOrder,
    crises: expected.activeCrises,
    crisisEffect: expected.crisisEffect,
    failure: failed === 0 ? "none" : failed === runs.length ? "certain" : "possible",
  };
}

/** Veränderung der Kasse bei mittlerem Zufall. Ein Sechstel der Rechenzeit einer ganzen Prognose. */
export async function expectedCashFlow(gameState: any): Promise<number> {
  return (await GameMechanics.processQuarterTurn(gameState, undefined, { luck: () => 1 })).quarterResults?.netCashFlow ?? 0;
}
