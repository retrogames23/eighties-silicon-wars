// Zentrale Hardware-Verwaltung - Single Source of Truth
import { type CustomChip } from "@/lib/game/types";
import { PARTS, partPrice, type PartType } from "@/data/hardwareParts";

export interface HardwareComponent {
  id: string;
  name: string;
  type: PartType;
  performance: number;
  /** Einkaufspreis im abgefragten Quartal. */
  cost: number;
  /** Einkaufspreis beim Erscheinen. */
  launchCost: number;
  description: string;
  year: number;
  quarter?: number;
  available: boolean;
  isCustomChip?: boolean;
  exclusiveToPlayer?: boolean;
  /** Im Preis enthaltene Abgabe an den Rivalen, von dem der Chip stammt. */
  royalty?: number;
  from?: string;
  /** Vorhanden, aber durch einen Vertrag gesperrt. */
  bound?: boolean;
}

interface KnownPart { performance: number; cost: number; year: number; quarter: number; royalty?: number }

export class HardwareManager {
  /**
   * Holt alle verfügbaren Hardware-Komponenten basierend auf Jahr, Quartal und Custom Chips
   */
  static getAvailableComponents(
    currentYear: number, 
    currentQuarter: number, 
    customChips: CustomChip[] = []
  ): HardwareComponent[] {
    const components: HardwareComponent[] = [];
    let componentId = 0;

    // Historische Hardware (verfügbar für alle basierend auf Timeline)
    (Object.entries(PARTS) as [PartType, typeof PARTS[PartType]][]).forEach(([type, hardwareList]) => {
      hardwareList.forEach(hw => {
        const isTimeAvailable = (currentYear > hw.year) || 
                               (currentYear === hw.year && currentQuarter >= hw.quarter);
        
        components.push({
          id: `hw-${componentId++}`,
          name: hw.name,
          type,
          performance: hw.performance,
          cost: partPrice(type, hw.cost, hw, currentYear, currentQuarter),
          launchCost: hw.cost,
          description: `hardware:descriptions.${hw.descriptionKey}`,
          year: hw.year,
          quarter: hw.quarter,
          available: isTimeAvailable,
          isCustomChip: false,
          exclusiveToPlayer: false
        });
      });
    });

    // Custom Chips (exklusiv für Spieler durch Forschung)
    customChips.forEach(chip => {
      components.push({
        id: `custom-${chip.id}`,
        name: this.customChipDisplayName(chip),
        type: chip.type as HardwareComponent['type'],
        performance: chip.performance,
        cost: partPrice(chip.type as PartType, chip.cost, { year: chip.developedYear, quarter: chip.developedQuarter }, currentYear, currentQuarter) + (chip.royalty ?? 0),
        royalty: chip.royalty,
        from: chip.from,
        launchCost: chip.cost,
        description: '',
        year: chip.developedYear,
        quarter: chip.developedQuarter,
        available: true,
        isCustomChip: true,
        exclusiveToPlayer: true
      });
    });

    return components;
  }

  /** Schlüssel der Texte zu einem Bauteil. Eigene Chips haben keinen. */
  static partKey(name: string): string | undefined {
    return Object.values(PARTS).flat().find(c => c.name === name)?.descriptionKey;
  }

  /** Anzeigename eigener Chips — so steht er auch im gebauten Modell. */
  static customChipDisplayName(chip: { name: string }): string {
    return `${chip.name} ⭐`;
  }

  /**
   * Eigene Chips der laufenden Partie. Modelle speichern nur Bauteil-NAMEN,
   * deshalb müssen Leistung und Kosten über den Namen auffindbar sein.
   * Wird vor jeder Quartalsberechnung und in der Werkbank gesetzt.
   */
  private static customChips: CustomChip[] = [];
  static setCustomChips(chips: CustomChip[] | undefined | null): void {
    this.customChips = chips ?? [];
  }

  private static findPart(type: 'cpu' | 'gpu' | 'memory' | 'sound', name: string): KnownPart | null {
    const part = PARTS[type].find(c => c.name === name);
    if (part) return part;
    const chip = this.customChips.find(c => c.type === type && this.customChipDisplayName(c) === name);
    return chip ? { performance: chip.performance, cost: chip.cost, year: chip.developedYear, quarter: chip.developedQuarter, royalty: chip.royalty } : null;
  }

  /** `cost` ist der Preis beim Erscheinen; den heutigen nennt `calculateModelCost`. */
  static getComponentByCPU(cpu: string): KnownPart | null {
    return this.findPart('cpu', cpu);
  }

  static getComponentByGPU(gpu: string): KnownPart | null {
    return this.findPart('gpu', gpu);
  }

  static getComponentByRAM(ram: string): KnownPart | null {
    return this.findPart('memory', ram);
  }

  static getComponentBySound(sound: string): KnownPart | null {
    return this.findPart('sound', sound);
  }

  /** Laufwerk oder Bildschirm nach Name. */
  static getAccessory(name: string): KnownPart & { type: 'storage' | 'display' } | null {
    for (const type of ['storage', 'display'] as const) {
      const hit = PARTS[type].find(c => c.name === name);
      if (hit) return { ...hit, type };
    }
    return null;
  }

  /** Materialkosten eines Geräts zu den Preisen dieses Quartals: dieselben, die das Teile-Regal zeigt. */
  static calculateModelCost(model: {
    cpu: string;
    gpu?: string;
    ram: string;
    sound: string;
    accessories?: string[];
    case?: { price: number };
  }, year: number, quarter: number): number {
    const price = (type: PartType, part: KnownPart | null) => part ? partPrice(type, part.cost, part, year, quarter) + (part.royalty ?? 0) : 0;
    let total = price('cpu', this.getComponentByCPU(model.cpu))
      + price('gpu', model.gpu ? this.getComponentByGPU(model.gpu) : null)
      + price('memory', this.getComponentByRAM(model.ram))
      + price('sound', this.getComponentBySound(model.sound))
      + (model.case?.price || 80);
    for (const name of model.accessories ?? []) {
      const part = this.getAccessory(name);
      total += part ? price(part.type, part) : 50;
    }
    return total;
  }
}
