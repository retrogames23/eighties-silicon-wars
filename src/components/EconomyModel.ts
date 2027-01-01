// Überarbeitetes Wirtschafts-System mit korrekter Drei-Tier-Gewinn-Kalkulation.
//
// REFACTOR (Konzept v2):
//   - Drei-Tier-Accounting: Direct (BOM) | Amortized (Dev) | Period (Marketing/F&E/Overhead)
//   - Periodenkosten werden NICHT mehr pro Modell verbucht (Doppelbuchung beseitigt).
//     Marketing/F&E werden zentral in GameMechanics.processQuarterTurn als Quartalsausgaben
//     gebucht. EconomyModel berechnet pro Modell nur noch Direct- und Amortized-Kosten.
//   - Margen-Korridore (Verkaufspreis ggü. BOM, Brutto):
//       Budget-Segment      : 25–35 %
//       Mid-Range           : 35–50 %
//       Premium             : 50–65 %
//   - Inflation 3 %/Jahr auf BOM, Gehälter, Marketing-Effizienz.
//   - Markt-Events können BOM-Multiplikator setzen (price_multiplier aus market_events).
//
// Der "alte" Marketing-pro-Einheit-Posten bleibt als reiner Reporting-Wert in der
// ProfitBreakdown enthalten (zur Anzeige der effektiven Marketing-Last je Modell),
// fließt aber NICHT mehr in netProfit ein, um Doppelbuchung zu vermeiden.

import { HardwareManager } from "@/utils/HardwareManager";
import {
  getParadigmMaxPriceMultiplier,
  getParadigmDeductions,
  type Segment,
} from "@/lib/game/ParadigmEvents";

export type AppealPart = 'cpu' | 'gpu' | 'ram' | 'sound' | 'storage' | 'display';
export type AppealDeduction = 'expectation' | 'gui' | 'noGpu' | 'noSound' | 'noStorage' | 'oldStorage';
export interface AppealBreakdown {
  /** Sockel, den jedes Gerät bekommt. */
  base: number;
  /** `usual`: Punkte mit Technik auf dem Stand des Jahres; mehr sind möglich. */
  parts: { part: AppealPart; points: number; usual: number }[];
  deductions: { reason: AppealDeduction; points: number }[];
}

/** Wie wichtig jeder Zielgruppe ein Bauteil ist (Summe je 1). */
const APPEAL_WEIGHTS: Record<Segment, Partial<Record<AppealPart, number>>> = {
  gamer:       { cpu: 0.20, gpu: 0.35, ram: 0.15, sound: 0.20, storage: 0.10 },
  business:    { cpu: 0.30, gpu: 0.05, ram: 0.31, sound: 0.05, storage: 0.15, display: 0.14 },
  workstation: { cpu: 0.35, gpu: 0.10, ram: 0.30, sound: 0.05, storage: 0.20 },
};

// Preisverfall-Konstanten pro Komponententyp (pro Quartal)
export const PRICE_DECAY_RATES = {
  cpu: 0.03,
  gpu: 0.04,
  memory: 0.05,
  sound: 0.02,
  storage: 0.03,
  display: 0.025,
} as const;

// Jährliche Inflationsrate
export const ANNUAL_INFLATION = 0.03;

// Margen-Korridore pro Preis-Segment (Brutto = (Price-BOM)/Price)
export const MARGIN_CORRIDORS = {
  budget:   { min: 0.25, max: 0.35 },
  midrange: { min: 0.35, max: 0.50 },
  premium:  { min: 0.50, max: 0.65 },
} as const;

export type PriceTier = keyof typeof MARGIN_CORRIDORS;

export interface ProfitBreakdown {
  revenue: number;
  bomCosts: number;            // Direct: Bill of Materials × Stückzahl
  developmentCosts: number;    // INFO ONLY: anteilige Dev-Kosten (beim Start bezahlt)
  marketingCosts: number;      // INFO ONLY (nicht in netProfit!)
  productionCosts: number;     // Direct: Fertigung 8 % BOM
  fixedOverhead: number;       // Direct: $50 / Einheit (Logistik etc.)
  grossProfit: number;         // revenue − bomCosts
  netProfit: number;           // revenue − (bom + production + overhead)
  grossMargin: number;         // grossProfit / revenue (0..1)
  priceTier: PriceTier;
}

/** Appeal points gamers deduct from a model without a graphics chip. */
export const NO_GPU_GAMER_APPEAL_PENALTY = 20;
/** Appeal points gamers deduct from a model without a sound chip. */
export const NO_SOUND_GAMER_APPEAL_PENALTY = 12;
/** Appeal points business/workstation buyers deduct from a model without any drive. */
export const NO_STORAGE_PRO_APPEAL_PENALTY = 15;
/** Gamers accept a cheap cassette drive, but no storage at all hurts appeal. */
export const NO_STORAGE_GAMER_APPEAL_PENALTY = 10;
/** From this year on, a cassette drive alone no longer satisfies gamers. */
export const GAMER_FLOPPY_REQUIRED_YEAR = 1986;

const STORAGE_ACCESSORIES = ['Kassettenlaufwerk', 'Diskettenlaufwerk 5.25"', 'Diskettenlaufwerk 3.5"',
  'Festplatte 5MB', 'Festplatte 10MB', 'Festplatte 20MB', 'CD-ROM Drive'];

export class EconomyModel {

  /** Inflations-Faktor relativ zu 1983. */
  static getInflationFactor(year: number): number {
    return Math.pow(1 + ANNUAL_INFLATION, Math.max(0, year - 1983));
  }

  /** Bestimmt Preis-Tier eines Modells aus dem Verkaufspreis. */
  static classifyPriceTier(price: number, year: number): PriceTier {
    const infl = this.getInflationFactor(year);
    if (price < 700 * infl) return 'budget';
    if (price < 2200 * infl) return 'midrange';
    return 'premium';
  }

  /**
   * BOM-Kosten mit Preisverfall, Inflation und Event-Multiplikator.
   */
  static calculateBOMCostsWithDecay(
    model: any,
    currentYear: number,
    currentQuarter: number,
    eventMultiplier: number = 1
  ): number {
    const baseCost = HardwareManager.calculateModelCost(model);
    const quartersSinceStart = (currentYear - 1983) * 4 + (currentQuarter - 1);

    const components = ['cpu', 'gpu', 'memory', 'sound'] as const;
    let adjustedCost = 0;

    components.forEach(compType => {
      const compData = this.getComponentData(model, compType);
      if (compData) {
        const decayRate = PRICE_DECAY_RATES[compType] || 0.03;
        const currentPrice = compData.cost * Math.pow(1 - decayRate, quartersSinceStart);
        adjustedCost += Math.max(compData.cost * 0.3, currentPrice);
      }
    });

    const accessoryCost = (baseCost - this.getBaseComponentsCost(model)) * Math.pow(0.98, quartersSinceStart);
    adjustedCost += Math.max(accessoryCost * 0.5, accessoryCost);

    // Inflation auf finale BOM
    adjustedCost *= this.getInflationFactor(currentYear);
    // Markt-Events (z.B. RAM-Knappheit)
    adjustedCost *= eventMultiplier;

    return Math.round(adjustedCost);
  }

  /** Marktgeltung nach Alter: Jedes Quartal verliert ein Gerät 10 % seiner Zugkraft. */
  static calculateObsolescenceFactor(
    releaseYear: number,
    releaseQuarter: number,
    currentYear: number,
    currentQuarter: number
  ): number {
    const quartersSinceRelease = (currentYear - releaseYear) * 4 + (currentQuarter - releaseQuarter);
    return Math.pow(0.9, Math.max(0, quartersSinceRelease));
  }

  /**
   * Drei-Tier-Aufschlüsselung. Periodenkosten (Marketing/F&E/Gehalt) werden
   * hier NICHT mehr abgezogen — die werden zentral pro Quartal gebucht.
   */
  /** Kosten je verkauftem Gerät: Material, 8 % Fertigung, Versand. */
  static costPerSale(unitCost: number, year: number): number {
    return this.productionCost(unitCost) + this.shippingCost(year);
  }

  /** Herstellung eines Geräts: Material und 8 % Fertigung. Fällig, sobald es gebaut wird. */
  static productionCost(unitCost: number): number {
    return unitCost * 1.08;
  }

  /** Versand je Gerät. Fällig erst beim Verkauf. */
  static shippingCost(year: number): number {
    return 50 * this.getInflationFactor(year);
  }

  /** Vertrieb und Verwaltung kosten jede Firma diesen Anteil ihres Umsatzes. */
  static readonly ADMIN_SHARE = 0.18;

  /** Preis, ab dem ein verkauftes Gerät alle Kosten deckt, die es selbst verursacht. */
  static breakEvenPrice(unitCost: number, year: number): number {
    return this.costPerSale(unitCost, year) / (1 - this.ADMIN_SHARE);
  }

  static calculateProfitBreakdown(
    model: any,
    unitsSold: number,
    bomCosts: number,
    marketingBudget: number,
    year: number,
    /** Fertigungsaufschlag; auf eigenen Montagelinien entfällt er. */
    surcharge = 0.08,
  ): ProfitBreakdown {
    const revenue = unitsSold * model.price;
    const totalBOMCosts = bomCosts * unitsSold;

    // AMORTIZED: erwartete Lebenszeit-Stückzahl (8 Quartale typisch).
    // Conservativ: höchstens 10 % vom Stückpreis als anteilige Dev-Kosten.
    const estimatedLifetimeUnits = Math.max(1, unitsSold * 8);
    const developmentCostPerUnit = Math.min(
      model.price * 0.1,
      (model.developmentCost || 0) / estimatedLifetimeUnits
    );
    const developmentCosts = developmentCostPerUnit * unitsSold;

    // Reine Reporting-Kennzahl: was würde Marketing pro Einheit kosten?
    // Geht NICHT in netProfit ein (Periodenkosten zentral verbucht).
    const marketingCosts = unitsSold > 0 ? marketingBudget : 0;

    // Direct: Fertigungs-Overhead.
    const productionCosts = totalBOMCosts * surcharge;

    // Direct: Logistik/Verpackung pro Einheit, mit Inflation.
    const fixedOverhead = unitsSold * 50 * this.getInflationFactor(year);

    const grossProfit = revenue - totalBOMCosts;
    // Entwicklungskosten wurden beim Projektstart vollständig bezahlt und sind
    // hier nur Kennzahl — sonst würden sie ein zweites Mal vom Konto abgehen.
    const netProfit = revenue - (totalBOMCosts + productionCosts + fixedOverhead);
    const grossMargin = revenue > 0 ? grossProfit / revenue : 0;
    const priceTier = this.classifyPriceTier(model.price, year);

    return {
      revenue,
      bomCosts: totalBOMCosts,
      developmentCosts: Math.round(developmentCosts),
      marketingCosts: Math.round(marketingCosts),
      productionCosts: Math.round(productionCosts),
      fixedOverhead: Math.round(fixedOverhead),
      grossProfit,
      netProfit: Math.round(netProfit),
      grossMargin,
      priceTier,
    };
  }

  // Helper-Funktionen
  static getComponentData(model: any, compType: string): { cost: number } | null {
    switch (compType) {
      case 'cpu': return HardwareManager.getComponentByCPU(model.cpu);
      case 'gpu': return HardwareManager.getComponentByGPU(model.gpu);
      case 'memory': return HardwareManager.getComponentByRAM(model.ram);
      case 'sound': return HardwareManager.getComponentBySound(model.sound);
      default: return null;
    }
  }

  static getBaseComponentsCost(model: any): number {
    const cpu = HardwareManager.getComponentByCPU(model.cpu)?.cost || 50;
    const gpu = HardwareManager.getComponentByGPU(model.gpu)?.cost || 30;
    const ram = HardwareManager.getComponentByRAM(model.ram)?.cost || 40;
    const sound = HardwareManager.getComponentBySound(model.sound)?.cost || 5;
    return cpu + gpu + ram + sound;
  }

  /**
   * Was eine Zielgruppe an der Technik eines Geräts schätzt: je Bauteil die erreichten und die
   * üblichen Punkte sowie die Abzüge. Die Technik zählt gegenüber dem Stand des Jahres: Ein altes
   * Gerät fällt zurück, auch wenn es neu aufgelegt wird. Der Testbericht zeigt dieselben Zahlen.
   */
  static appealBreakdown(model: any, segment: string, year: number, quarter: number = 1): AppealBreakdown {
    const weights = APPEAL_WEIGHTS[segment as Segment] ?? APPEAL_WEIGHTS.business;
    const perf: Record<AppealPart, number> = {
      cpu: HardwareManager.getComponentByCPU(model.cpu)?.performance ?? 10,
      gpu: model.gpu ? (HardwareManager.getComponentByGPU(model.gpu)?.performance ?? 10) : 0,
      ram: HardwareManager.getComponentByRAM(model.ram)?.performance ?? 10,
      sound: HardwareManager.getComponentBySound(model.sound)?.performance ?? 5,
      storage: this.guessAccessoryPerformance(model, 'storage'),
      display: this.guessAccessoryPerformance(model, 'display'),
    };
    // "Stand der Technik": 100 %-Maßstab, dem die Erwartungen der Käufer folgen.
    const sota = this.getSotaPerformance(year, quarter);
    const parts = (Object.keys(weights) as AppealPart[]).map(part => ({
      part,
      points: 75 * weights[part]! * Math.min(1.2, perf[part] / Math.max(1, sota[part])),
      usual: 75 * weights[part]!,
    }));

    const deductions: AppealBreakdown['deductions'] = [];
    const deduct = (reason: AppealDeduction, points: number) => { if (points > 0) deductions.push({ reason, points }); };
    const { expectation, gui } = getParadigmDeductions(segment as Segment, year, quarter, perf.ram, perf.gpu);
    deduct('expectation', expectation);
    deduct('gui', gui);
    if (segment === 'gamer') {
      // Gamers shun machines without a graphics chip and want sound.
      if (!model.gpu) deduct('noGpu', NO_GPU_GAMER_APPEAL_PENALTY);
      if (!model.sound) deduct('noSound', NO_SOUND_GAMER_APPEAL_PENALTY);
      if (!this.hasGamerStorage(model, year)) deduct(this.hasStorage(model) ? 'oldStorage' : 'noStorage', NO_STORAGE_GAMER_APPEAL_PENALTY);
    } else if (!this.hasStorage(model)) deduct('noStorage', NO_STORAGE_PRO_APPEAL_PENALTY); // Pros need a drive to save work.
    return { base: 15, parts, deductions };
  }

  /** Technik-Wert (5..100) eines Geräts für eine Zielgruppe. */
  static calculateSegmentAppeal(model: any, segment: string, year: number, quarter: number = 1): number {
    const { base, parts, deductions } = this.appealBreakdown(model, segment, year, quarter);
    const appeal = base + parts.reduce((s, p) => s + p.points, 0) - deductions.reduce((s, d) => s + d.points, 0);
    return Math.max(5, Math.min(100, appeal));
  }

  /**
   * Was Käufer je Komponententyp erwarten: das jeweils stärkste Bauteil, gemittelt
   * über die letzten zwei Jahre. Neue Technik setzt sich also nach und nach durch.
   */
  private static sotaCache: Record<number, Record<string, number>> = {};
  static getSotaPerformance(year: number, quarter: number): Record<string, number> {
    const key = year * 4 + quarter;
    if (this.sotaCache[key]) return this.sotaCache[key];
    const start = 1983 * 4 + 1;
    const recent = [0, 1, 2, 3, 4, 5, 6, 7].map(back => {
      const idx = Math.max(start, key - back) - 1;
      return HardwareManager.getAvailableComponents(Math.floor(idx / 4), (idx % 4) + 1, []);
    });
    const best = (type: string) => recent
      .map(comps => comps.filter(c => c.type === type && c.available).reduce((m, c) => Math.max(m, c.performance), 10))
      .reduce((s, m) => s + m, 0) / recent.length;
    const sota = {
      cpu: best('cpu'),
      gpu: best('gpu'),
      ram: best('memory'),
      sound: best('sound'),
      storage: best('storage'),
      display: best('display'),
    };
    this.sotaCache[key] = sota;
    return sota;
  }

  /** Storage/Display kommen aus model.accessories (Strings). Heuristik via HardwareManager. */
  static hasStorage(model: { accessories?: unknown }): boolean {
    return Array.isArray(model.accessories) && model.accessories.some((a) => STORAGE_ACCESSORIES.includes(a as string));
  }

  /** Gamers accept a cassette until 1985; from 1986 they expect a floppy or better. */
  static hasGamerStorage(model: { accessories?: unknown }, year: number): boolean {
    if (!Array.isArray(model.accessories)) return false;
    return model.accessories.some((a) =>
      STORAGE_ACCESSORIES.includes(a as string) && (year < GAMER_FLOPPY_REQUIRED_YEAR || a !== 'Kassettenlaufwerk'));
  }

  static guessAccessoryPerformance(model: any, type: 'storage' | 'display'): number {
    if (!model.accessories || !Array.isArray(model.accessories)) return 15;
    const candidates = (type === 'storage'
      ? ['Kassettenlaufwerk', 'Diskettenlaufwerk 5.25"', 'Diskettenlaufwerk 3.5"',
         'Festplatte 5MB', 'Festplatte 10MB', 'Festplatte 20MB', 'CD-ROM Drive']
      : ['RF Modulator', 'Composite Monitor', 'RGB Monitor',
         'EGA Monitor', 'VGA Monitor', 'Multisync Monitor']);
    const present = model.accessories.filter((a: string) => candidates.includes(a));
    // No drive at all scores below even a cassette drive.
    if (present.length === 0) return type === 'storage' ? 0 : 15;
    // Performance-Score grob aus dem HardwareManager-Baseline (gleiche Reihenfolge → steigend).
    const ranks: Record<string, number> = {
      'Kassettenlaufwerk': 10, 'Diskettenlaufwerk 5.25"': 35, 'Diskettenlaufwerk 3.5"': 50,
      'Festplatte 5MB': 60, 'Festplatte 10MB': 65, 'Festplatte 20MB': 70, 'CD-ROM Drive': 55,
      'RF Modulator': 15, 'Composite Monitor': 35, 'RGB Monitor': 65,
      'EGA Monitor': 75, 'VGA Monitor': 85, 'Multisync Monitor': 95,
    };
    return Math.max(...present.map((p: string) => ranks[p] ?? 15));
  }

  static getSegmentMaxPrice(segment: string, year: number, quarter: number = 1): number {
    const basePrices = { gamer: 800, business: 2000, workstation: 5000 };
    const basePrice = basePrices[segment as keyof typeof basePrices] || 1000;
    const stepped = basePrice + (year - 1983) * (segment === 'gamer' ? 40 : segment === 'business' ? 200 : 400);
    // Inflations-Aufschlag + Paradigm-Event-Multiplikator (z.B. Preisschlacht 1983).
    return stepped * this.getInflationFactor(year) * getParadigmMaxPriceMultiplier(segment as Segment, year, quarter);
  }

  static getSeasonalityFactor(quarter: number): number {
    const factors = { 1: 0.8, 2: 1.0, 3: 1.1, 4: 1.4 };
    return factors[quarter as keyof typeof factors] || 1.0;
  }
}
