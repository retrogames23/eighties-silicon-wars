// Baut aus der Werkbank-Auswahl ein Modell. Eine Quelle für die Oberfläche und
// die automatischen Spieler der Balance-Tests.

import { GameMechanics } from "@/lib/game/GameMechanics";
import { newId } from "@/lib/game/Playthrough";
import type { HardwareComponent } from "@/utils/HardwareManager";
import type { ComputerModel, ComponentsSnapshot } from "@/types/ComputerModel";

export interface ModelDraft {
  name: string;
  price: number;
  components: HardwareComponent[];
  case: NonNullable<ComputerModel["case"]>;
  year: number;
  quarter: number;
}

/** Durchschnittsleistung der gewählten Teile (0, wenn nichts gewählt ist). */
export function averagePerformance(components: HardwareComponent[]): number {
  if (components.length === 0) return 0;
  return Math.round(components.reduce((sum, c) => sum + c.performance, 0) / components.length);
}

export function draftComplexity(components: HardwareComponent[]): number {
  return Math.max(20, averagePerformance(components));
}

/** Einmalige Entwicklungskosten der aktuellen Auswahl. */
export function draftDevelopmentCost(components: HardwareComponent[], year: number): number {
  return GameMechanics.calculateDevelopmentCost(draftComplexity(components), year);
}

/** Materialkosten je Gerät zum heutigen Listenpreis. */
export function draftUnitCost(components: HardwareComponent[], casePrice: number): number {
  return components.reduce((sum, c) => sum + c.cost, 0) + casePrice;
}

export function buildModel(draft: ModelDraft): ComputerModel {
  const { components, year, quarter } = draft;
  const part = (type: HardwareComponent["type"]) => components.find(c => c.type === type)?.name;
  const accessories = components.filter(c => c.type === "storage" || c.type === "display").map(c => c.name);
  const cpu = part("cpu") ?? "Unknown";
  const gpu = part("gpu");
  const ram = part("memory") ?? "Unknown";
  const sound = part("sound") ?? "PC Speaker";
  const complexity = draftComplexity(components);
  const componentsSnapshot: ComponentsSnapshot = {
    cpu, gpu: gpu ?? "Unknown", memory: ram, sound, accessories, case: draft.case.name,
  };

  return {
    id: newId("model"),
    name: draft.name,
    displayName: draft.name,
    baseName: draft.name,
    revision: 1,
    revisedAtQuarter: quarter,
    revisedAtYear: year,
    componentsSnapshot,
    cpu, gpu, ram, sound, accessories,
    case: draft.case,
    status: "development",
    price: draft.price,
    performance: averagePerformance(components),
    developmentCost: draftDevelopmentCost(components, year),
    developmentTime: GameMechanics.calculateDevelopmentTime(complexity),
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
