// Baut aus der Werkbank-Auswahl ein Modell. Eine Quelle für die Oberfläche und
// die automatischen Spieler der Balance-Tests.

import { developmentCost, developmentTime } from "@/lib/game/ModelDevelopment";
import { joinFamily, SUCCESSOR_COST } from "@/lib/game/Family";
import { newId } from "@/lib/game/Playthrough";
import { recommendPrice } from "@/lib/game/Market";
import { emptyMarket } from "@/lib/game/MarketView";
import { EconomyModel } from "@/components/EconomyModel";
import type { HardwareComponent } from "@/utils/HardwareManager";
import type { ComputerModel, ComponentsSnapshot } from "@/types/ComputerModel";

export interface ModelDraft {
  name: string;
  price: number;
  components: HardwareComponent[];
  case: NonNullable<ComputerModel["case"]>;
  year: number;
  quarter: number;
  /** Familie, die fortgesetzt wird, und die bisherigen Geräte der Firma. */
  successor?: { family: string; models: ComputerModel[] };
}

/** Durchschnittsleistung der gewählten Teile (0, wenn nichts gewählt ist). */
export function averagePerformance(components: HardwareComponent[]): number {
  if (components.length === 0) return 0;
  return Math.round(components.reduce((sum, c) => sum + c.performance, 0) / components.length);
}

export function draftComplexity(components: HardwareComponent[]): number {
  return Math.max(20, averagePerformance(components));
}

/** Einmalige Entwicklungskosten der aktuellen Auswahl; ein Nachfolger übernimmt vieles vom Vorgänger. */
export function draftDevelopmentCost(components: HardwareComponent[], year: number, successor = false): number {
  const cost = developmentCost(draftComplexity(components), year);
  return successor ? Math.round(cost * SUCCESSOR_COST / 1000) * 1000 : cost;
}

/** Bauteil-Namen einer Auswahl, wie Markt und Kostenrechnung sie lesen. */
export function draftSpec(components: HardwareComponent[]) {
  const part = (type: HardwareComponent["type"]) => components.find(c => c.type === type)?.name;
  return {
    cpu: part("cpu") ?? "Unknown",
    gpu: part("gpu"),
    ram: part("memory") ?? "Unknown",
    sound: part("sound") ?? "PC Speaker",
    accessories: components.filter(c => c.type === "storage" || c.type === "display").map(c => c.name),
  };
}

/** Materialkosten je Gerät in diesem Quartal — dieselbe Rechnung wie beim Verkauf. */
export function draftUnitCost(components: HardwareComponent[], casePrice: number, year: number, quarter: number): number {
  return EconomyModel.calculateBOMCostsWithDecay({ ...draftSpec(components), case: { price: casePrice } }, year, quarter);
}

export function buildModel(draft: ModelDraft): ComputerModel {
  const { components, year, quarter } = draft;
  const { cpu, gpu, ram, sound, accessories } = draftSpec(components);
  const complexity = draftComplexity(components);
  const family = draft.successor ? joinFamily(draft.successor.models, draft.successor.family) : null;
  const componentsSnapshot: ComponentsSnapshot = {
    cpu, gpu: gpu ?? "Unknown", memory: ram, sound, accessories, case: draft.case.name,
  };

  return {
    id: newId("model"),
    name: draft.name,
    displayName: draft.name,
    baseName: draft.name,
    revision: 1,
    ...family,
    revisedAtQuarter: quarter,
    revisedAtYear: year,
    componentsSnapshot,
    cpu, gpu, ram, sound, accessories,
    case: draft.case,
    status: "development",
    price: draft.price,
    performance: averagePerformance(components),
    developmentCost: draftDevelopmentCost(components, year, family !== null),
    developmentTime: developmentTime(complexity),
    developmentProgress: 0,
    complexity,
    unitsSold: 0,
    // Vorläufig — bei Fertigstellung auf das echte Erscheinungsquartal gesetzt.
    releaseQuarter: quarter,
    releaseYear: year,
    hasMouseSupport: accessories.some(a => a.toLowerCase().includes("mouse")),
    hasNetworkSupport: accessories.some(a => a.toLowerCase().includes("network")),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

/**
 * Kostendeckender Preis in diesem Quartal und ein Richtpreis ohne Konkurrenz.
 * Das Spiel selbst rät zu Preiszielen (PriceGoals.ts); der Richtpreis dient den Testspielern, die von Hand rechnen.
 * `costFactor`: heutiger Teilepreis gegenüber Liste. Die Empfehlung rechnet wie die
 * Rivalen mit Listenpreisen und gibt Schwankungen nur weiter, wenn sonst Verlust droht.
 */
export function priceGuide(model: ComputerModel, year: number, quarter: number, costFactor = 1): { breakEven: number; recommended: number } {
  const unitCost = EconomyModel.calculateBOMCostsWithDecay(model, year, quarter);
  const breakEven = EconomyModel.breakEvenPrice(unitCost * costFactor, year);
  return {
    breakEven,
    recommended: Math.max(recommendPrice(model, EconomyModel.costPerSale(unitCost, year), emptyMarket(year, quarter).units), breakEven),
  };
}

/** Eingegebener Preis in ganzen Dollar, null bei unbrauchbarer Eingabe. */
export function parsePrice(text: string): number | null {
  const price = Math.round(Number(text));
  return text.trim() !== "" && Number.isFinite(price) && price >= 1 ? price : null;
}

/** Preis von Hand, ein Preisziel endet damit; gilt ab dem laufenden Quartal. Eingestellte Geräte bleiben, wie sie sind. */
export function withPrice(models: ComputerModel[], id: string, price: number): ComputerModel[] {
  return models.map(m => m.id === id && m.status !== "discontinued" ? { ...m, price, priceGoal: undefined } : m);
}
