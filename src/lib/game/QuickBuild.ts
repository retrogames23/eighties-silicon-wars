// Der Schnellbau der Werkbank: wählt Teile und Gehäuse, die zusammen zur Kasse passen.

import { EconomyModel } from "@/components/EconomyModel";
import { draftDevelopmentCost, draftUnitCost } from "@/lib/game/ModelFactory";
import type { HardwareComponent } from "@/utils/HardwareManager";

export type PresetKind = "budget" | "balanced" | "highend";

/** So viele Geräte muss die Kasse nach der Entwicklung noch bauen können. */
export const FIRST_RUN = 500;
/** So viel dürfen die Teile höchstens kosten, gemessen an den besten. */
const SHARE: Record<PresetKind, number> = { budget: 0.25, balanced: 0.5, highend: 1 };

const SLOTS = ["cpu", "gpu", "memory", "sound", "storage"] as const;

interface Situation { cash: number; year: number; quarter: number; successor?: boolean }

/** Wie viele Geräte die Kasse nach der Entwicklung noch bauen kann. */
export function affordableRun(parts: HardwareComponent[], casePrice: number, { cash, year, quarter, successor }: Situation): number {
  const unit = EconomyModel.productionCost(draftUnitCost(parts, casePrice, year, quarter));
  return Math.floor((cash - draftDevelopmentCost(parts, year, successor)) / unit);
}

/**
 * Stellt ein Gerät zusammen: „High-End“ aus den besten Teilen, „Ausgewogen“ und „Budget“ für
 * einen Teil ihres Preises (`SHARE`). Gespart wird zuerst dort, wo je verlorenem
 * Leistungspunkt am meisten Geld frei wird. Reicht die Kasse nicht für die erste Serie, wird
 * weiter gespart (`limited`). `run`: So viele Geräte kann die Kasse bauen.
 */
export function quickBuild<C extends { available: boolean; price: number }>(
  kind: PresetKind, components: HardwareComponent[], cases: C[], now: Situation,
): { parts: HardwareComponent[]; case: C | undefined; limited: boolean; run: number } {
  const shelf = (type: HardwareComponent["type"]) =>
    components.filter(c => c.type === type && c.available).sort((a, b) => a.performance - b.performance);
  const housings = cases.filter(c => c.available).sort((a, b) => a.price - b.price);
  const housing = kind === "budget" ? housings[0] : kind === "highend" ? housings.at(-1) : housings[Math.floor((housings.length - 1) / 2)];

  let parts = SLOTS.map(type => shelf(type).at(-1)).filter((c): c is HardwareComponent => !!c);
  /** Tauscht ein Teil gegen ein billigeres; `false`, wenn es nichts Billigeres gibt. */
  const save = () => {
    const swaps = parts.flatMap(from => shelf(from.type).filter(to => to.cost < from.cost)
      .map(to => ({ from, to, worth: (from.cost - to.cost) / Math.max(1, from.performance - to.performance) })));
    if (swaps.length === 0) return false;
    const { from, to } = swaps.reduce((a, b) => b.worth > a.worth ? b : a);
    parts = parts.map(c => c === from ? to : c);
    return true;
  };
  const material = () => parts.reduce((sum, c) => sum + c.cost, 0);
  const run = () => affordableRun(parts, housing?.price ?? 0, now);

  const target = material() * SHARE[kind];
  while (material() > target && save());
  let limited = false;
  while (run() < FIRST_RUN && save()) limited = true;
  return { parts, case: housing, limited, run: Math.max(0, run()) };
}
