// Eigene Chips aus der Forschung.
import type { CustomChip } from "@/lib/game/types";
import { HardwareManager } from "@/utils/HardwareManager";

// Custom Hardware Development durch kumulative Forschungsausgaben
export function attemptCustomChip(
  year: number,
  quarter: number,
  existingCustomChips: CustomChip[] = [],
  /** Kumulierte WIRKSAME Forschungsausgaben. */
  totalResearchSpent: number = 0,
  /** Quartals-RNG der Partie: Neuladen ändert das Ergebnis nicht. */
  rand: () => number = Math.random,
): CustomChip | null {
  // Chance: 2 % je $50k kumulierter Forschung, höchstens 25 % pro Quartal.
  const baseChance = Math.min(0.25, (totalResearchSpent / 50000) * 0.02);
  if (rand() >= baseChance) return null;

  // Nur GPU und Sound Custom Chips (besseres Preis/Leistungsverhältnis)
  const chipType = rand() > 0.5 ? 'gpu' : 'sound';

  // Verhindere zu viele Custom Chips des gleichen Typs
  const sameTypeCount = existingCustomChips.filter(c => c.type === chipType).length;
  if (sameTypeCount >= 3) return null; // Max 3 pro Typ

  // Custom Chips sind deutlich besser im Preis/Leistungsverhältnis
  const maturity = Math.min(1, totalResearchSpent / 1_000_000);
  const marketEquivalent = bestMarketHardware(chipType, year, quarter);
  const customPerformance = Math.round(marketEquivalent.performance * (1.1 + maturity * 0.15)); // 10–25 % mehr Leistung
  const customCost = Math.round(marketEquivalent.cost * (0.85 - maturity * 0.1)); // 15–25 % günstiger

  const customChip: CustomChip = {
    id: `custom-${chipType}-${year}-${quarter}`,
    name: customChipName(chipType, year, existingCustomChips.map(c => c.name), rand),
    type: chipType,
    performance: customPerformance,
    cost: customCost,
    developedYear: year,
    developedQuarter: quarter,
    exclusiveToPlayer: true
  };

  return customChip;
}

/** Das beste Teil am Markt zu diesem Zeitpunkt, mit seinem damaligen Preis. */
export function bestMarketHardware(type: string, year: number, quarter: number): { performance: number; cost: number } {
  return HardwareManager.getAvailableComponents(year, quarter, [])
    .filter(c => c.type === type && c.available)
    .reduce((best, c) => c.performance > best.performance ? c : best, { performance: 1, cost: 1 });
}

/** Name eines neuen Chips — eindeutig, weil Modelle ihre Teile über den Namen finden. */
export function customChipName(type: string, year: number, taken: string[] = [], rand: () => number = Math.random): string {
  const prefixes = {
    cpu: ['Phoenix', 'Quantum', 'Nova', 'Apex', 'Vector'],
    gpu: ['Vision', 'Pixel', 'Render', 'Crystal', 'Spectrum'],
    sound: ['Audio', 'Sonic', 'Wave', 'Echo', 'Harmony'],
    case: ['Elite', 'Professional', 'Master', 'Premium', 'Custom']
  };
  const names = prefixes[type as keyof typeof prefixes].map(p => `${p} ${type.toUpperCase()}-${year}`);
  const free = names.filter(n => !taken.includes(n));
  const pool = free.length > 0 ? free : names;
  return pool[Math.floor(rand() * pool.length)];
}
