// Eigene Chips aus der Forschung.
import type { CustomChip } from "@/lib/game/types";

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
  const marketEquivalent = bestMarketHardware(chipType, year);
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

export function bestMarketHardware(type: string, year: number): { performance: number; cost: number } {
  // Beste verfügbare Markt-Hardware für Vergleich
  const hardwareData = {
    gpu: {
      1983: { performance: 25, cost: 45 },
      1984: { performance: 35, cost: 70 },
      1985: { performance: 45, cost: 120 },
      1986: { performance: 55, cost: 180 },
      1987: { performance: 70, cost: 250 },
      1988: { performance: 80, cost: 300 }
    },
    sound: {
      1983: { performance: 25, cost: 35 },
      1984: { performance: 45, cost: 80 },
      1985: { performance: 35, cost: 50 },
      1986: { performance: 60, cost: 120 },
      1987: { performance: 75, cost: 150 },
      1988: { performance: 85, cost: 180 }
    }
  };

  const typeData = hardwareData[type as keyof typeof hardwareData];
  const yearData = typeData?.[year as keyof typeof typeData] || typeData?.[1988] || { performance: 50, cost: 100 };

  return yearData;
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
