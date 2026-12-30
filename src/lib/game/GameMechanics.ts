// Game mechanics and AI competition logic
import { investorHelp } from '@/lib/game/Shareholders';
import { advanceMegaProjects, projectFirm, type MegaProjects } from '@/lib/game/Projects';
import { advanceOwners, familyOf, loyaltyOf, type Owners } from "@/lib/game/Family";
import type { Capacity } from '@/lib/game/Capacity';
import type { SupplyContract } from '@/lib/game/Supply';
import type { ComputerModel } from '@/types/ComputerModel';
import { getNewsForQuarter } from '@/data/NewsEvents';
import { HardwareManager } from '@/utils/HardwareManager';
import { ModelStatusGuard } from '@/services/ModelStatusGuard';
import { quarterSeed, quarterRng } from '@/lib/game/rng';
import { addProfit, playerValue, valueRanking, type RankedCompany } from '@/lib/game/CompanyValue';
import { PLAYER_ID, type MarketInput } from '@/lib/game/Market';
import { snapshotOf } from '@/lib/game/SalesAnalysis';
import { reportMarket, type MarketReport } from '@/lib/game/MarketReport';
import type { RivalBooks, RivalMove } from '@/lib/game/RivalTurn';
import type { MarketShares, RivalUnitHistory } from '@/lib/game/MarketShare';
import { StaffService } from '@/services/StaffService';
import { LoanService } from '@/services/LoanService';
import { activeWorldEvents as eventsInEffect } from '@/lib/game/Playthrough';
import { AREA_TO_ROLE, capForArea, effectiveSpend, type BudgetArea } from '@/lib/game/BudgetRules';

/** Entwicklungskosten: Grundbetrag plus Aufwand je Komplexitätspunkt (1983er $). */
export const DEVELOPMENT_COST_BASE = 50_000;
export const DEVELOPMENT_COST_PER_COMPLEXITY = 2_500;
/** Überziehungszins je Quartal auf ein negatives Konto (20 % p. a.). */
export const OVERDRAFT_RATE_PER_QUARTER = 0.05;
/** Letztes gespieltes Quartal. */
export const FINAL_YEAR = 1992;
export const FINAL_QUARTER = 4;

export interface Competitor {
  id: string;
  name: string;
  marketShare: number;
  reputation: number;
  models: CompetitorModel[];
  marketingBudget: number;
  developmentBudget: number;
  /** Hauptzielgruppe (nur Anzeige — verkauft wird an alle). */
  segment?: 'gamer' | 'business' | 'workstation';
  /** Bekanntheit 0..1. */
  awareness?: number;
  /** Ab hier: fehlt in Spielständen von vor der eigenen Kasse (siehe rivalsOf). */
  cash?: number;
  status?: 'active' | 'bankrupt';
  /** Abrechnung des letzten Quartals. */
  books?: RivalBooks;
  /** Umsätze der letzten vier Quartale (für den Betriebskredit). */
  revenueHistory?: number[];
  /** Kapazität im laufenden Quartal und Reservierung fürs nächste (siehe Capacity.ts). */
  capacity?: Capacity;
  capacityPlan?: number;
  /** Laufender Liefervertrag (siehe Supply.ts). */
  supply?: SupplyContract;
  /** Gewinne der letzten vier Quartale (für den Firmenwert). */
  profitHistory?: number[];
  /** Entscheidungen fürs laufende Quartal, mit Grund. */
  moves?: RivalMove[];
  /** Verlustquartale in Folge. */
  lossQuarters?: number;
  /** Laufende Kosten nach Sparmaßnahmen (1 = normal). */
  overheadFactor?: number;
  /** Benutzte Geräte je Produktfamilie. */
  owners?: Owners;
  /** Großprojekte (siehe Projects.ts). */
  projects?: MegaProjects;
  /** Modellnummer des neuesten Geräts. */
  generation?: number;
  /** Anteile aller Firmen in der Hauptzielgruppe im letzten Quartal (0..1). */
  segmentShares?: Record<string, number>;
}

export interface CompetitorModel {
  name: string;
  price: number;
  performance: number;
  unitsSold: number;
  releaseQuarter: number;
  releaseYear: number;
  /** Preis ohne Preiskrieg-Nachlass. */
  listPrice?: number;
  /** Verbaute Teile. Ältere Spielstände haben sie noch nicht. */
  spec?: { cpu: string; gpu?: string; ram: string; sound?: string; accessories: string[] };
  /** Produktfamilie (siehe Family.ts); ohne Angabe eine eigene. */
  family?: string;
  familySince?: number;
  /** Lager, Lagerwert je Gerät und bestellte Menge fürs laufende Quartal (siehe Production.ts). */
  stock?: number;
  stockCost?: number;
  productionPlan?: number;
  /** In diesem Quartal gebaut; nur während der Abrechnung gesetzt. */
  produced?: number;
  /** War im letzten Quartal vor dessen Ende ausverkauft. */
  soldOut?: boolean;
}

export interface MarketEvent {
  id: string;
  title: string;
  description: string;
  effect: string;
  impact: {
    marketGrowth?: number;
    demandShift?: { segment: string; change: number }[];
    priceChange?: number;
  };
}

export interface CustomChip {
  id: string;
  name: string;
  type: 'cpu' | 'gpu' | 'sound' | 'case';
  performance: number;
  cost: number;
  description: string;
  developedYear: number;
  developedQuarter: number;
  exclusiveToPlayer: boolean;
}

export interface GameEndCondition {
  isGameEnded: boolean;
  /** Ausgang als Schlüssel — den Text setzt die Oberfläche (game:end.result.*). */
  outcome?: 'win' | 'podium' | 'other' | 'bankrupt';
  /** Nur bei Bankrott: Quartal und Kontogrenze. */
  bankruptcy?: { quarter: number; year: number; limit: number };
  finalResults?: {
    playerRank: number;
    /** Firmenwert des Spielers und Rangliste danach. */
    companyValue: number;
    ranking: RankedCompany[];
    finalMarketShare: number;
    totalRevenue: number;
    customChipsCount: number;
  };
}

export interface QuarterTurnResult {
  updatedGameState: any;
  updatedCompetitors: Competitor[];
  quarterResults: any;
  newsEvents: any[];
  marketData: MarketReport | null;
  newCustomChip?: CustomChip;
  gameEndCondition?: GameEndCondition;
}

// Zeitbasierte Hardware-Verfügbarkeit (historisch korrekt)
export const HARDWARE_TIMELINE = {
  1983: {
    1: ['MOS 6502', 'Zilog Z80', 'MOS VIC', '4KB RAM', '16KB RAM', 'PC Speaker', 'Kassettenlaufwerk', 'RF Modulator'],
    2: ['TI TMS9918'],
    3: ['Diskettenlaufwerk 5.25"'],
    4: ['AY-3-8910', 'Composite Monitor']
  },
  1984: {
    1: ['Intel 8086', 'Atari GTIA', '64KB RAM'],
    2: ['Motorola 68000'],
    3: ['Commodore VIC-II', 'SID 6581'],
    4: ['RGB Monitor']
  },
  1985: {
    1: ['Intel 80286', '256KB RAM'],
    2: ['Yamaha YM2149', 'Festplatte 5MB'],
    3: ['Diskettenlaufwerk 3.5"'],
    4: ['EGA Graphics']
  },
  1986: {
    1: ['Intel 80386', '512KB RAM'],
    2: ['VGA Graphics', 'AdLib Sound'],
    3: ['1MB RAM', 'Festplatte 10MB'],
    4: ['CD-ROM Drive (experimentell)']
  },
  1987: {
    1: ['Sound Blaster', '2MB RAM'],
    2: ['Super VGA', 'Festplatte 20MB'],
    3: ['Intel 80387 Coprozessor'],
    4: ['MIDI Interface']
  },
  1988: {
    1: ['Intel 80486', '4MB RAM'],
    2: ['Festplatte 40MB', 'VGA Plus'],
    3: ['CD-ROM Standard'],
    4: ['Netzwerkkarte']
  },
  1989: {
    1: ['8MB RAM', 'Super VGA 1MB'],
    2: ['Festplatte 80MB'],
    3: ['Sound Blaster Pro'],
    4: ['Local Bus Graphics']
  },
  1990: {
    1: ['Intel 80486DX', '16MB RAM'],
    2: ['Festplatte 120MB', 'SCSI Interface'],
    3: ['Multimedia Extensions'],
    4: ['High-End Workstation Components']
  },
  1991: {
    1: ['32MB RAM', 'Festplatte 200MB'],
    2: ['SVGA High-Res', 'Advanced Sound Cards'],
    3: ['CD-ROM 2x Speed'],
    4: ['Early Pentium Prototypes']
  },
  1992: {
    1: ['64MB RAM', 'Festplatte 500MB'],
    2: ['VESA Local Bus'],
    3: ['Final Generation Components'],
    4: ['Game Ende - PC-Ära beginnt']
  }
};

export const MARKET_EVENTS: MarketEvent[] = [
  {
    id: 'crash_1983',
    title: 'Video Game Crash',
    description: 'Der Videospielmarkt bricht zusammen. Heimcomputer werden wichtiger!',
    effect: '+20% Nachfrage nach Heimcomputern',
    impact: {
      marketGrowth: 0.2,
      demandShift: [{ segment: 'gamer', change: 0.25 }]
    }
  },
  {
    id: 'price_war',
    title: 'Preiskampf',
    description: 'Commodore senkt drastisch die Preise. Der Markt wird härter umkämpft.',
    effect: '-15% Durchschnittspreise',
    impact: {
      priceChange: -0.15
    }
  },
  {
    id: 'tech_breakthrough',
    title: 'Technologischer Durchbruch',
    description: 'Neue Chip-Technologie wird verfügbar.',
    effect: '+10% Leistung für neue Modelle',
    impact: {
      marketGrowth: 0.1
    }
  },
  {
    id: 'business_boom',
    title: 'Business-Computer Boom',
    description: 'Unternehmen investieren massiv in Computer-Technologie!',
    effect: '+30% Business-Nachfrage',
    impact: {
      demandShift: [{ segment: 'business', change: 0.3 }]
    }
  },
  {
    id: 'graphics_revolution',
    title: 'Grafik-Revolution',
    description: 'Neue Spiele fordern bessere Grafik-Hardware!',
    effect: 'Grafik wird wichtiger für Verkäufe',
    impact: {
      demandShift: [{ segment: 'gamer', change: 0.2 }]
    }
  },
  {
    id: 'sound_trend',
    title: 'Sound wird wichtig',
    description: 'Musikspiele und Audio-Software treiben Sound-Chip Nachfrage.',
    effect: '+25% Sound-Chip Nachfrage',
    impact: {
      demandShift: [{ segment: 'gamer', change: 0.15 }]
    }
  },
  {
    id: 'recession_quarter',
    title: 'Wirtschaftsflaute',
    description: 'Die Wirtschaft schwächelt - Kunden sind preisbewusster.',
    effect: '-20% Gesamtmarkt, Preissensitivität steigt',
    impact: {
      marketGrowth: -0.2,
      priceChange: -0.1
    }
  },
  {
    id: 'ram_shortage',
    title: 'RAM-Knappheit',
    description: 'Weltweiter Speicher-Chip Mangel treibt RAM-Preise hoch.',
    effect: '+50% RAM-Kosten',
    impact: {
      priceChange: 0.1
    }
  },
  {
    id: 'magazine_review_boost',
    title: 'Positive Presse',
    description: 'Computer-Magazine loben innovative Designs!',
    effect: '+15% Reputation für innovative Modelle',
    impact: {
      marketGrowth: 0.15
    }
  },
  {
    id: 'trade_show_success',
    title: 'CeBIT Erfolg',
    description: 'Erfolgreiche Messe steigert allgemeine Computer-Nachfrage.',
    effect: '+10% Marktgröße für 2 Quartale',
    impact: {
      marketGrowth: 0.1
    }
  }
];

/** Werbe-Budget, das halb so stark wirkt wie höchstens möglich (1983er $). */
const AD_HALF_EFFECT = 90_000;

/** Ruf, auf den sich eine Firma einpendelt, die einfach ordentlich Geräte verkauft. */
const EVERYDAY_REPUTATION = 70;

export class GameMechanics {
  static calculateModelComplexity(model: any): number {
    // Basis-Komplexität abhängig von Komponenten
    let complexity = 20; // Basis
    
    // Nutze HardwareManager für konsistente Daten
    const cpuData = HardwareManager.getComponentByCPU(model.cpu);
    const gpuData = HardwareManager.getComponentByGPU(model.gpu);
    const ramData = HardwareManager.getComponentByRAM(model.ram);
    const soundData = HardwareManager.getComponentBySound(model.sound);
    
    // Komponenten-basierte Komplexität
    complexity += (cpuData?.performance || 20) * 0.4;
    complexity += (gpuData?.performance || 15) * 0.2;
    complexity += (ramData?.performance || 10) * 0.2;
    complexity += (soundData?.performance || 5) * 0.1;
    
    // Zusätzliche Komponenten erhöhen Komplexität
    if (model.accessories && model.accessories.length > 0) {
      complexity += model.accessories.length * 10;
    }
    
    return Math.min(100, complexity);
  }

  static calculateDevelopmentTime(complexity: number): number {
    // Schnellere Entwicklung: 1-2 Quartale statt 1-3
    if (complexity <= 40) return 1; // Erhöht von 30 auf 40
    return 2; // Maximal 2 Quartale statt 3
  }

  /**
   * Einmalige Kosten eines neuen Modells (Konstruktion, Prototypen, Werkzeuge).
   * Unabhängig von den Stückkosten, die je verkauftem Gerät anfallen.
   */
  static calculateDevelopmentCost(complexity: number, year: number): number {
    const inflation = Math.pow(1.03, Math.max(0, year - 1983));
    const raw = (DEVELOPMENT_COST_BASE + complexity * DEVELOPMENT_COST_PER_COMPLEXITY) * inflation;
    return Math.round(raw / 1000) * 1000;
  }

  /**
   * Entwicklungsfortschritt eines Quartals. `developmentSpend` ist das
   * WIRKSAME Budget (siehe BudgetRules.effectiveSpend). Als Erscheinungstermin
   * gilt das Quartal der Fertigstellung — erst ab da altert das Modell.
   */
  static updateModelDevelopment(models: any[], developmentSpend: number, year: number, quarter: number): any[] {
    const speed = Math.max(0.5, Math.min(2.0, developmentSpend / 30000)); // 30k = 1x
    return models.map(model => {
      if (model.status !== 'development') return model;
      const progress = Math.min(100, (model.developmentProgress ?? 0) + (100 / (model.developmentTime || 1)) * speed);
      return progress >= 100
        ? { ...model, status: 'released', developmentProgress: 100, releaseYear: year, releaseQuarter: quarter }
        : { ...model, developmentProgress: progress };
    });
  }

  // Custom Hardware Development durch kumulative Forschungsausgaben
  static attemptCustomHardwareDevelopment(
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
    const marketEquivalent = this.getBestMarketHardware(chipType, year);
    const customPerformance = Math.round(marketEquivalent.performance * (1.1 + maturity * 0.15)); // 10–25 % mehr Leistung
    const customCost = Math.round(marketEquivalent.cost * (0.85 - maturity * 0.1)); // 15–25 % günstiger
    
    const customChip: CustomChip = {
      id: `custom-${chipType}-${year}-${quarter}`,
      name: this.generateCustomChipName(chipType, year, existingCustomChips.map(c => c.name), rand),
      type: chipType,
      performance: customPerformance,
      cost: customCost,
      description: `${this.generateCustomChipDescription(chipType, year)} - ${Math.round(((customPerformance/customCost) / (marketEquivalent.performance/marketEquivalent.cost) - 1) * 100)}% besseres Preis/Leistung`,
      developedYear: year,
      developedQuarter: quarter,
      exclusiveToPlayer: true
    };
    
    return customChip;
  }

  static getBestMarketHardware(type: string, year: number): { performance: number; cost: number } {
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
  static generateCustomChipName(type: string, year: number, taken: string[] = [], rand: () => number = Math.random): string {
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

  static calculateCustomChipPerformance(type: string, budget: number, year: number): number {
    const basePerfByType = { cpu: 50, gpu: 45, sound: 60, case: 40 };
    const basePerf = basePerfByType[type as keyof typeof basePerfByType] || 50;
    
    // Budget-Bonus: +20% bei 100k Budget
    const budgetBonus = Math.min(0.4, budget / 250000);
    
    // Jahr-Bonus: Technologie wird besser über Zeit
    const yearBonus = (year - 1983) * 0.05;
    
    return Math.round(basePerf * (1 + budgetBonus + yearBonus));
  }

  static calculateCustomChipCost(type: string, budget: number): number {
    const baseCostByType = { cpu: 80, gpu: 60, sound: 40, case: 30 };
    const baseCost = baseCostByType[type as keyof typeof baseCostByType] || 50;
    
    // Custom Chips sind etwa 30% günstiger als Markt-Äquivalente
    return Math.round(baseCost * 0.7);
  }

  static generateCustomChipDescription(type: string, year: number): string {
    const descriptions = {
      cpu: `Proprietärer ${year} Prozessor mit optimierter Architektur`,
      gpu: `Exklusiver Grafikchip mit erweiterten ${year} Features`,
      sound: `Custom Audio-Chip mit proprietären ${year} Sound-Algorithmen`, 
      case: `Maßgeschneidertes ${year} Gehäuse-Design mit optimierter Kühlung`
    };
    
    return descriptions[type as keyof typeof descriptions] || 'Custom Hardware-Komponente';
  }

  /**
   * Berechnet ein Quartal. Rein aus dem übergebenen Spielstand: keine
   * Datenbank, kein Netz, kein Math.random — gleicher Stand, gleiches Ergebnis.
   * Mit `forecast` gilt ein vorgegebener Zufall (siehe Forecast.ts).
   */
  static async processQuarterTurn(
    gameState: any, _competitors?: Competitor[], forecast?: { luck: (firmId: string) => number },
  ): Promise<QuarterTurnResult> {
    const { budget, models, company } = gameState;
    
    // Difficulty-Profil aus dem GameState lesen (Legacy-Saves → "easy").
    const { getDifficultyFromGameState, getActiveCrises } = await import('@/lib/game/Difficulty');
    const { rivalsOf, toMarketFirms } = await import('@/lib/game/CompetitorAI');
    const { rivalsAfterAds, rivalsAfterProduction, runRivalTurn } = await import('@/lib/game/RivalTurn');
    const { quarterShares, trailingShares, withShares } = await import('@/lib/game/MarketShare');
    const diff = getDifficultyFromGameState(gameState);

    // Verkäufe der letzten Quartale, Spieler und Rivalen (für Marktanteile).
    const prevUnitHistory: number[] = gameState.unitHistory ?? [];
    const prevRivalHistory: RivalUnitHistory = gameState.rivalUnitHistory ?? {};

    // 1. Spielstand von nach dem Spielende: nichts mehr zu rechnen.
    if (gameState.year > FINAL_YEAR) {
      // Ältere Spielstände haben keine Verkäufe der Rivalen, aber die Anteile.
      const shares = Object.keys(prevRivalHistory).length > 0
        ? trailingShares(prevUnitHistory, prevRivalHistory)
        : {
          player: company.marketShare ?? 0,
          rivals: Object.fromEntries((gameState.competitors ?? []).map((c: Competitor) => [c.id, c.marketShare])),
        };
      const finalCompetitors = withShares(rivalsOf(gameState.competitors, diff, FINAL_YEAR, FINAL_QUARTER), shares);
      return {
        updatedGameState: gameState,
        quarterResults: null,
        updatedCompetitors: finalCompetitors,
        gameEndCondition: this.calculateFinalResults(gameState, shares, finalCompetitors),
        newsEvents: [],
        marketData: null
      };
    }

    // Eigene Chips für alle Bauteil-Abfragen dieser Partie bekannt machen.
    HardwareManager.setCustomChips(gameState.customChips);

    // Wirksames Budget: Geld ohne passende Leute verpufft, über der Team-
    // Kapazität wirkt es nur noch gebremst. Bezahlt wird immer das volle Budget.
    const team = gameState.staff ?? [];
    const staff = StaffService.aggregate(team);
    const effective = (area: BudgetArea) =>
      effectiveSpend(budget[area] ?? 0, capForArea(area, staff), staff.byRole[AREA_TO_ROLE[area]] > 0);
    const effectiveBudget = {
      marketing: effective('marketing'),
      development: effective('development'),
      research: effective('research'),
      support: effective('support'),
    };

    // 2. Entwicklungsfortschritt aktualisieren
    const updatedModels = this.updateModelDevelopment(
      models, effectiveBudget.development, gameState.year, gameState.quarter,
    );
    
    // Preisverfall: Single Source of Truth ist EconomyModel.calculateBOMCostsWithDecay
    // (wird pro Modell in der Sales-Sim angewandt). Der frühere PriceDecayManager-Call
    // war ein console.log-Stub und wurde entfernt.
    
    // Wende Obsoleszenz auf bestehende Modelle an
    const modelsWithObsolescence = updatedModels.map(model => {
      if (model.status === 'released' && model.releaseYear && model.releaseQuarter) {
        const obsolescenceInfo = this.calculateObsolescenceInfo(
          model.releaseYear, 
          model.releaseQuarter, 
          gameState.year, 
          gameState.quarter
        );
        
        return {
          ...model,
          obsolescenceFactorCurrent: obsolescenceInfo.factor,
          quartersSinceRelease: obsolescenceInfo.quarters
        };
      }
      return model;
    });
    
    // 3. Custom Hardware Development
    const totalResearchSpent = (gameState.totalResearchSpent || 0) + effectiveBudget.research;
    const newCustomChip = this.attemptCustomHardwareDevelopment(
      gameState.year,
      gameState.quarter,
      gameState.customChips ?? [],
      totalResearchSpent,
      quarterRng('chips', gameState.year, gameState.quarter, gameState.seedSalt),
    );
    
    // 4. NEWS EVENTS
    const newsEvents = getNewsForQuarter(gameState.quarter, gameState.year);
    
    // 5. PORTFOLIO-SIMULATION: Sammle alle markt-relevanten Modelle, gruppiere nach Segment,
    //    teile Marktanteile innerhalb des Segments (Kannibalisierung).
    let totalRevenue = 0;
    let totalProductCosts = 0;
    let totalUnitsSold = 0;
    const modelResults: any[] = [];
    const salesByModelId = new Map<string, { unitsSold: number; revenue: number; profit: number; stock: number; stockCost: number }>();

    // 5b. KI-Welt-Events (LLM-Narrativ, geclampt) → Sim-Multiplikatoren.
    //     Das LLM liefert nur Stärke/Segmente; die Wirkung rechnet worldEventsToSimEffects.
    const activeWorldEvents = eventsInEffect(gameState.worldEvents);
    const { worldEventsToSimEffects } = await import('@/lib/game/WorldDirector');
    const worldFx = worldEventsToSimEffects(activeWorldEvents);
    let demandMultiplier = 1;
    const segmentDemandMultiplier: Partial<Record<'gamer' | 'business' | 'workstation', number>> = worldFx.segmentDemandMultiplier;

    // 5b-2. Deterministischer Krisenkalender (Single Source für Live-Spiel und
    //       Headless-Balance-Runner). Wirkt zusätzlich zu LLM-/DB-Events.
    const crisisState = getActiveCrises(diff, gameState.year, gameState.quarter);
    demandMultiplier *= crisisState.demandMultiplier;
    // Teilemarkt: ein Tagespreis für alle Firmen.
    const Supply = await import('@/lib/game/Supply');
    const parts = Supply.partsMarket(diff, gameState.year, gameState.quarter, gameState.seedSalt, worldFx.bomMultiplier);
    const activeCrisisKeys = crisisState.active.map(c => c.key);

    // 5c. Großprojekte und Preiskriege.
    const LateGame = await import('@/lib/game/LateGame');
    const prevPriceWars: import('@/lib/game/LateGame').PriceWar[] = gameState.priceWars ?? [];
    const megaRun = advanceMegaProjects(
      gameState.megaProjects ?? {}, projectFirm(gameState.revenueHistory, 0).yearRevenue,
    );
    // Was Investoren mitbringen, wirkt auf dieselben Größen wie die Großprojekte.
    const help = investorHelp(gameState.vcRounds);
    const megaFx = {
      ...megaRun.effects,
      pullMultiplier: megaRun.effects.pullMultiplier * help.pull,
      bomMultiplier: megaRun.effects.bomMultiplier * help.parts,
    };
    const bomMultiplier = parts.index * megaFx.bomMultiplier;

    // 5d. Deterministischer Quartals-Seed (Anti-Save-Scumming) inkl. Spiel-Salt.
    const rngSeed = quarterSeed(null, gameState.year, gameState.quarter, gameState.seedSalt);


    // Segment-Reputation: Marken werden pro Zielgruppe wahrgenommen. Wer sich
    // konsequent auf ein Segment fokussiert, baut dort Bindung auf.
    const SEGMENTS = ['gamer', 'business', 'workstation'] as const;
    const prevSegmentReputation: Record<string, number> = {
      gamer: company.segmentReputation?.gamer ?? company.reputation ?? 50,
      business: company.segmentReputation?.business ?? company.reputation ?? 50,
      workstation: company.segmentReputation?.workstation ?? company.reputation ?? 50,
    };
    const segmentUnits: Record<string, number> = { gamer: 0, business: 0, workstation: 0 };


    // 5e. Ein gemeinsamer Markt: Käufer wählen zwischen allen Geräten und dem Nichtkauf.
    const Market = await import('@/lib/game/Market');
    const { EconomyModel } = await import('@/components/EconomyModel');
    const relevantModels = ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence);

    // Werbung wirkt noch im selben Quartal auf die Bekanntheit.
    const buyersNow = SEGMENTS.reduce((s, seg) => s + Market.baseBuyers(seg, gameState.year, gameState.quarter), 0);
    const newBrandAwareness = Market.nextAwareness({
      points: company.brandAwareness ?? 0,
      marketing: effectiveBudget.marketing,
      halfEffectBudget: AD_HALF_EFFECT * EconomyModel.getInflationFactor(gameState.year),
      buyersShare: (prevUnitHistory.at(-1) ?? 0) / buyersNow,
    });

    const advertised: Competitor[] = rivalsAfterAds(
      rivalsOf(gameState.competitors, diff, gameState.year, gameState.quarter),
      buyersNow, prevRivalHistory, gameState.year,
    );
    const playerFirm = {
      id: Market.PLAYER_ID,
      awareness: Market.awarenessToReach(newBrandAwareness),
      reputation: prevSegmentReputation as Record<typeof SEGMENTS[number], number>,
      pull: megaFx.pullMultiplier,
      loyalty: loyaltyOf(gameState.owners, Market.usualBuyers(gameState.year, gameState.quarter)),
      devices: relevantModels.map(m => ({ id: m.id, device: m })),
    };
    const wantedInput: MarketInput = {
      year: gameState.year,
      quarter: gameState.quarter,
      seed: rngSeed,
      demand: Object.fromEntries(SEGMENTS.map(seg =>
        [seg, demandMultiplier * (segmentDemandMultiplier[seg] ?? 1)])) as Record<typeof SEGMENTS[number], number>,
      firms: [playerFirm, ...toMarketFirms(advertised, diff, gameState.year, gameState.quarter)],
      luck: forecast?.luck,
    };
    const ownUnits = (result: import('@/lib/game/Market').MarketResult, id: string) =>
      SEGMENTS.reduce((s, seg) => s + result.units[Market.PLAYER_ID][id][seg], 0);

    // 5f. Produktion: bestellt und bezahlt, bevor sich zeigt, wie viele kaufen.
    //     Die Empfehlung rechnet mit mittlerem Zufall und verrät den echten nicht.
    const Production = await import('@/lib/game/Production');
    // Rivalen haben ihre Mengen schon im Vorquartal festgelegt und zahlen wie der Spieler vorab.
    const competitors = rivalsAfterProduction(
      advertised, Market.resolveMarket({ ...wantedInput, luck: () => 1 }), gameState.year, gameState.quarter,
      parts, prevRivalHistory,
    );
    const demandInput: MarketInput = {
      ...wantedInput, firms: [playerFirm, ...toMarketFirms(competitors, diff, gameState.year, gameState.quarter)],
    };
    const expected = Market.resolveMarket({ ...demandInput, luck: () => 1 });
    const orders = relevantModels.map(m => {
      const recommended = Production.recommendQuantity(ownUnits(expected, m.id), Production.stockOf(m));
      return {
        id: m.id, recommended, wanted: m.productionPlan ?? recommended,
        material: EconomyModel.calculateBOMCostsWithDecay(m, gameState.year, gameState.quarter, megaFx.bomMultiplier),
      };
    });
    const CapacityRules = await import('@/lib/game/Capacity');
    const Credit = await import('@/lib/game/OperatingCredit');
    const capacity = CapacityRules.capacityOf(gameState);
    const creditTerms = {
      limit: Credit.creditLimit({
        revenues: gameState.revenueHistory ?? [], stock: Production.stockValue(models),
        debt: LoanService.outstandingDebt(gameState.loans),
      }),
      rate: Credit.creditRate(gameState.year, company.reputation),
    };
    const production = Production.planProduction(
      orders, company.cash + (gameState.operatingCredit ? creditTerms.limit : 0),
      { units: CapacityRules.capacityUnits(capacity), lineUnits: CapacityRules.lineUnits(capacity) },
      {
        units: Supply.partsAvailable(gameState.supply, parts, prevUnitHistory),
        indexAt: units => Supply.averageIndex(gameState.supply, parts.index, units),
      },
    );
    const surcharge = Production.unitCostAt(1, production.contractShare);
    const unitCost = (material: number) => material * production.partsIndex * surcharge;

    const firms = demandInput.firms.map(f => f.id !== Market.PLAYER_ID ? f : {
      ...f, devices: relevantModels.map(m => ({ id: m.id, device: m, stock: Production.stockOf(m) + production.units.get(m.id)! })),
    });
    const marketInput: MarketInput = { ...demandInput, firms };
    const market = Market.resolveMarket(marketInput);
    const demanded = Market.resolveMarket(demandInput);

    let storageCosts = 0;
    let productionCosts = 0;
    for (const model of relevantModels) {
      const { recommended, wanted, material } = orders.find(o => o.id === model.id)!;
      const cost = unitCost(material);
      const produced = production.units.get(model.id)!;
      const segmentSales = market.units[Market.PLAYER_ID][model.id];
      const unitsSold = ownUnits(market, model.id);
      const settled = Production.settleStock({
        stock: Production.stockOf(model), stockCost: model.stockCost ?? 0, produced, cost, sold: unitsSold,
      });
      const breakdown = EconomyModel.calculateProfitBreakdown(
        model, unitsSold, settled.averageCost / surcharge, effectiveBudget.marketing, gameState.year,
        surcharge - 1,
      );

      totalRevenue += breakdown.revenue;
      productionCosts += produced * cost;
      storageCosts += settled.storage;
      // Kasse: Die ganze Produktion ist bezahlt, der Versand nur für Verkauftes.
      totalProductCosts += produced * cost + unitsSold * EconomyModel.shippingCost(gameState.year);
      totalUnitsSold += unitsSold;
      for (const seg of SEGMENTS) segmentUnits[seg] += segmentSales[seg];

      const sales = {
        unitsSold, revenue: breakdown.revenue, profit: breakdown.netProfit - settled.writeDown,
        stock: settled.left, stockCost: settled.stockCost,
      };
      salesByModelId.set(model.id, sales);
      modelResults.push({
        modelId: model.id,
        modelName: model.name,
        ...sales,
        price: model.price,
        profitBreakdown: breakdown,
        segmentUnits: segmentSales,
        stockBefore: Production.stockOf(model), recommended, wanted, produced, productionCost: cost,
        /** Wer das Gerät wollte, aber keines mehr bekam. */
        missed: Math.max(0, ownUnits(demanded, model.id) - unitsSold),
      });
    }

    // 5g. Kapazität: Was dieses Quartal kostet, und wie viele Plätze fürs nächste passen.
    //     Gerechnet mit dem Markt von heute, der Saison von morgen und Geräten, die dann fertig sind.
    const capacityCost = CapacityRules.capacityCosts(capacity, gameState.year);
    const creditUse = Credit.drawCredit(productionCosts, company.cash, creditTerms.rate);
    const nextAt = gameState.quarter === 4 ? { year: gameState.year + 1, quarter: 1 } : { year: gameState.year, quarter: gameState.quarter + 1 };
    const nextModels = ModelStatusGuard.getMarketRelevantModels(
      this.updateModelDevelopment(modelsWithObsolescence, effectiveBudget.development, nextAt.year, nextAt.quarter));
    const nextUnits = Market.previewSales({
      ...nextAt, demand: demandInput.demand,
      firms: [playerFirm, ...toMarketFirms(advertised, diff, gameState.year, gameState.quarter)],
    }, Market.PLAYER_ID)(nextModels.map(m => ({ id: m.id, device: m })));
    // Erwartete Einnahmen mit mittlerem Zufall: Die Empfehlung verrät den echten nicht.
    const expectedRevenue = relevantModels.reduce((s, m) => s + m.price * Math.min(
      ownUnits(expected, m.id), Production.stockOf(m) + production.units.get(m.id)!), 0);
    const nextDemand = Object.values(nextUnits).reduce((s, n) => s + n, 0);
    const nextMaterial = nextModels.reduce((s, m) => s + nextUnits[m.id]
      * EconomyModel.calculateBOMCostsWithDecay(m, nextAt.year, nextAt.quarter, bomMultiplier), 0) / Math.max(1, nextDemand);
    const recommendedBooking = CapacityRules.recommendBooking(capacity, nextDemand, CapacityRules.affordableUnits(
      company.cash + (gameState.operatingCredit ? creditTerms.limit : 0) + expectedRevenue, nextMaterial));
    const booking = gameState.capacityPlan === undefined ? recommendedBooking : CapacityRules.clampBooking(capacity, gameState.capacityPlan);
    const ordered = orders.reduce((s, o) => s + o.wanted, 0);
    const built = [...production.units.values()].reduce((s, n) => s + n, 0);
    const listMaterial = ordered > 0 ? orders.reduce((s, o) => s + o.wanted * o.material, 0) / ordered : 0;

    // 5h. Liefervertrag: Mindestabnahme abrechnen; ein neuer Vertrag beginnt nächstes Quartal.
    const shortfall = Supply.shortfallCost(gameState.supply, built);
    const supplyOffer = Supply.offerIndex(parts);
    const signed = gameState.supplyPlan !== undefined && listMaterial > 0 && Supply.canSign(gameState.supply)
      ? { units: Supply.clampContract(gameState.supplyPlan, prevUnitHistory), index: supplyOffer, material: Math.round(listMaterial) }
      : null;

    // Verkäufe der Rivalen aus demselben Markt.
    const soldBy = (firmId: string, deviceId: string) =>
      SEGMENTS.reduce((s, seg) => s + (market.units[firmId]?.[deviceId]?.[seg] ?? 0), 0);
    const competitorsAfterSales = competitors.map(c => ({
      ...c, models: c.models.map(m => ({ ...m, unitsSold: soldBy(c.id, m.name) })),
    }));
    const rivalUnitHistory: RivalUnitHistory = Object.fromEntries(competitorsAfterSales.map(c => [
      c.id,
      [...(prevRivalHistory[c.id] ?? []), c.models.reduce((s, m) => s + m.unitsSold, 0)].slice(-LateGame.WARRANTY_QUARTERS),
    ]));

    const modelsAfterSales = modelsWithObsolescence.map(model => {
      const sales = salesByModelId.get(model.id);
      if (!sales) return model;

      return {
        ...model,
        stock: sales.stock,
        stockCost: sales.stockCost,
        // Eine eigene Menge gilt für ein Quartal, danach wieder die Empfehlung.
        productionPlan: undefined,
        unitsSold: (model.unitsSold || 0) + sales.unitsSold,
        lifetimeRevenue: (model.lifetimeRevenue || 0) + sales.revenue,
        lifetimeProfit: (model.lifetimeProfit || 0) + sales.profit,
        lastQuarterUnitsSold: sales.unitsSold,
        lastQuarterPrice: model.price,
        lastQuarterRevenue: sales.revenue,
        lastQuarterProfit: sales.profit,
      };
    });

    // 6. ZENTRALE QUARTALSAUSGABEN (Periodenkosten — exakt EINMAL gebucht!).
    //    Marketing/F&E sind schon im Modell-NetProfit NICHT enthalten,
    //    deshalb hier sauber als Periodenkosten abziehen.
    //    Gehälter skalieren mit der Mitarbeiterzahl (kein doppelter Flat-Posten).
    const inflation = Math.pow(1.03, Math.max(0, gameState.year - 1983));
    // Step-2-Tuning: Garagenfirma 1983 darf nicht an Fixkosten ersticken.
    // $24k/Jahr Basis-Gehalt (vorher $30k) — entspricht eher 80er-Junior-Engineer.
    // Ohne Team zieht nur die Gründerin bzw. der Gründer ein Gehalt.
    const founderSalaryPerQuarter = 6000;
    const employeeCount = Math.max(1, staff.headcount);
    const salaries = staff.headcount > 0 ? staff.totalSalary : Math.round(founderSalaryPerQuarter * inflation);
    // Portfolio-Wartungskosten: $3k/Quartal je aktivem Modell (Support, Lager).
    const activeModelsCount = ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence).length;
    const portfolioMaintenance = Math.round(activeModelsCount * 3000 * inflation);
    // Mindest-Overhead: gesenkt, damit kleine Teams überleben.
    const fixedOverhead = Math.round((10000 + employeeCount * 1000) * inflation);

    // Skalierungskosten (Garantie, Bürokratie, Portfolio-Komplexität).
    const unitHistory: number[] = [...prevUnitHistory, totalUnitsSold].slice(-LateGame.WARRANTY_QUARTERS);
    const scale = LateGame.computeScaleCosts({
      year: gameState.year,
      unitHistory,
      supportBudget: effectiveBudget.support,
      employees: employeeCount,
      activeModels: activeModelsCount,
      periodCostBase: salaries + fixedOverhead + portfolioMaintenance,
    });

    const quarterlyExpenses = {
      productCosts: Math.round(totalProductCosts),
      storage: Math.round(storageCosts),
      marketing: budget.marketing,
      development: budget.development,
      research: budget.research,
      support: budget.support ?? 0,
      salaries,
      portfolioMaintenance,
      fixedOverhead,
      warranty: Math.round(scale.warrantyCost),
      // Vertrieb und Verwaltung: derselbe Anteil am Umsatz wie bei den Rivalen.
      bureaucracy: Math.round(scale.bureaucracyCost + totalRevenue * EconomyModel.ADMIN_SHARE * help.admin),
      portfolioComplexity: scale.portfolioComplexityCost,
      megaProjects: megaFx.buildCost + megaFx.upkeep,
      capacity: capacityCost.total,
      creditInterest: creditUse.interest,
      partsShortfall: shortfall,
      overdraftInterest: Math.round(Math.max(0, -company.cash) * OVERDRAFT_RATE_PER_QUARTER),
    };
    const totalPeriodExpenses = Object.values(quarterlyExpenses).reduce((sum, exp) => sum + exp, 0) - quarterlyExpenses.productCosts - megaFx.licenseIncome;
    const totalExpensesForReporting = Math.round(totalProductCosts + totalPeriodExpenses);

    totalProductCosts = Math.round(totalProductCosts);
    // 7. Kasse = Umsatz − Herstellung und Versand − Periodenkosten.
    const totalGrossProfit = totalRevenue - totalProductCosts;
    const totalProfit = totalGrossProfit - totalPeriodExpenses;
    let cashAfterOps = company.cash + totalProfit;

    // 7b. Kreditraten. Nach drei verpassten Raten zieht die Bank die Restschuld ein.
    const loanRun = LoanService.processQuarterPayments(gameState.loans, cashAfterOps);
    let loans = loanRun.loans;
    const loanCashOut = loanRun.totalPaid;
    cashAfterOps -= loanCashOut;
    let outstandingDebt = LoanService.outstandingDebt(loans);
    const netCashFlow = cashAfterOps - company.cash;

    // Gewinn für den Firmenwert, gerechnet wie bei den Rivalen: Neue Geräte wurden
    // schon beim Entwurf bezahlt, Zinsen stecken in den Raten — beides mindert ihn.
    const developmentSpent = (models as ComputerModel[])
      .filter(m => m.revisedAtYear === gameState.year && m.revisedAtQuarter === gameState.quarter)
      .reduce((s, m) => s + (m.developmentCost ?? 0), 0);
    const loanInterest = loanCashOut - (LoanService.outstandingDebt(gameState.loans) - outstandingDebt);
    // Volles Lager ist noch kein Verlust und Abverkauf kein geschenkter Gewinn: Was im
    // Lager dazukommt oder fehlt, zählt mit. Restposten sind schon in der Kasse.
    const stockBookValue = Production.stockValue(modelsAfterSales);
    const stockChange = stockBookValue - (gameState.stockBookValue ?? 0);
    const clearanceIncome = gameState.clearanceIncome ?? 0;
    const profitHistory = addProfit(
      gameState.profitHistory, totalProfit - developmentSpent - loanInterest + stockChange + clearanceIncome,
    );

    // 8. Marktanteil und Reputation Updates (inkl. Kredit-Default-Schaden).
    const stateWithSales = { ...gameState, models: modelsAfterSales };
    const shares = quarterShares(unitHistory, rivalUnitHistory);
    const newMarketShare = shares.player;
    const marketShareChange = newMarketShare - (company.marketShare || 0);
    // Der Ruf folgt dem Anteil der letzten vier Quartale: Ein Einzelquartal
    // schwankt schon durch Saison und Produktstarts der Rivalen zu stark.
    // Spielstände von vor dem gemeinsamen Markt haben keinen Vergleichswert.
    const comparable = prevUnitHistory.length === 0 || competitors.every(c => prevRivalHistory[c.id]);
    const yearShareChange = !comparable ? 0 : trailingShares(unitHistory, rivalUnitHistory).player
      - trailingShares(prevUnitHistory, prevRivalHistory).player;

    // Anti-Exploit: Per-Quartal-Cap auf Reputations-Änderung (kein Snowball aus Mega-Quartal).
    const { clampReputationDelta } = await import('@/lib/game/AntiExploit');
    const baseRepDelta = (modelResults.length > 0 ? 2 * (EVERYDAY_REPUTATION - company.reputation) / (EVERYDAY_REPUTATION - 50) : -1) + yearShareChange + loanRun.reputationDelta + scale.reputationDelta
      - Math.max(0, ...relevantModels.map(m => Market.priceHikeAnger(m.lastQuarterPrice, m.price)));
    // Preiskriege führt der stärkste Rivale der Zielgruppe — solange er sie sich leisten kann.
    const segmentLeaders = Object.fromEntries(SEGMENTS.map(seg => {
      const units = (c: Competitor) => Object.values(market.units[c.id] ?? {}).reduce((s, u) => s + u[seg], 0);
      const leader = competitors.filter(c => c.status !== 'bankrupt' && (c.cash ?? 0) > 1_000_000 && units(c) > 0)
        .sort((a, b) => units(b) - units(a))[0];
      return [seg, leader?.id];
    }));
    const newPriceWar = LateGame.maybeStartPriceWar(
      gameState.year, gameState.quarter, diff.rivalsFightBack, newMarketShare,
      segmentUnits as Record<'gamer' | 'business' | 'workstation', number>, prevPriceWars,
      segmentLeaders,
    );
    const cappedRepDelta = clampReputationDelta(baseRepDelta);
    const newReputation = Math.min(100, Math.max(0, company.reputation + cappedRepDelta));
    const reputationChange = newReputation - company.reputation;

    // 8a-2. Segment-Reputation: wo verkauft wurde, wächst die Markenbindung,
    //       wo nichts läuft, verblasst sie langsam Richtung globaler Reputation.
    const totalSegUnits = SEGMENTS.reduce((s, seg) => s + segmentUnits[seg], 0);
    const newSegmentReputation: Record<string, number> = {};
    for (const seg of SEGMENTS) {
      const prev = prevSegmentReputation[seg];
      const share = totalSegUnits > 0 ? segmentUnits[seg] / totalSegUnits : 0;
      // Fokus-Bonus (bis +4), sonst Drift Richtung globaler Reputation.
      const gain = share * 4 * (cappedRepDelta >= 0 ? 1 : 0.3);
      const drift = (newReputation - prev) * 0.15;
      newSegmentReputation[seg] = Math.max(0, Math.min(100, prev + gain + drift - (share === 0 ? 0.5 : 0)));
    }

    // 8b. Bankrott-Check je nach Schwierigkeit.
    //  - easy/hard: sofortiges Game Over wenn cash unter Schwelle.
    //  - normal: einmaliger Pflicht-Notkredit, danach Game Over beim zweiten Mal.
    //  Zusätzlich: technische Insolvenz über die Nettoposition (Cash − Schulden).
    let triggeredBankruptcy = false;
    let emergencyLoanGranted = false;
    const netWorth = cashAfterOps - outstandingDebt;
    if (cashAfterOps < diff.bankruptcyCashThreshold || netWorth < diff.bankruptcyNetWorthThreshold) {
      const alreadyTookEmergency = !!gameState.emergencyLoanUsed;
      const canTakeEmergency =
        diff.bankruptcyMode === "emergency_loan_then_game_over" &&
        !alreadyTookEmergency &&
        diff.emergencyLoanMaxAmount > 0 &&
        netWorth >= diff.bankruptcyNetWorthThreshold;

      if (canTakeEmergency) {
        // Kreditsumme deckt das echte Loch plus Puffer für zwei Quartale
        // Fixkosten — ein Notkredit darf nicht in den Folge-Bankrott führen.
        const gap = Math.max(0, -cashAfterOps);
        const buffer = Math.max(250_000, totalPeriodExpenses * 2);
        const principal = Math.round(
          Math.min(diff.emergencyLoanMaxAmount, Math.max(diff.emergencyLoanAmount, gap + buffer)),
        );
        cashAfterOps += principal;
        emergencyLoanGranted = true;
        loans = [...loans, LoanService.create({
          principal,
          annualRate: diff.emergencyLoanInterest,
          quartersTotal: diff.emergencyLoanQuarters,
          year: gameState.year,
          quarter: gameState.quarter,
        })];
        outstandingDebt = LoanService.outstandingDebt(loans);
      } else {
        triggeredBankruptcy = true;
      }
    }


    // 8c. Rivalen rechnen ab und entscheiden fürs nächste Quartal.
    const priceWars = [...prevPriceWars, ...(newPriceWar ? [newPriceWar] : [])].slice(-6);
    const nextCompetitors = runRivalTurn({
      rivals: competitors, firms, market, profile: diff, year: gameState.year, quarter: gameState.quarter,
      parts, demand: marketInput.demand, priceWars, priceWarDampen: megaFx.priceWarDampen,
      unitHistory: rivalUnitHistory,
    });

    // 8d. Nachvollziehbarkeit: Marktbericht und Markt dieses Quartals (Auswertung: SalesAnalysis.ts).
    const marketReport = reportMarket(marketInput, market, { ...company, id: PLAYER_ID }, competitors, relevantModels, gameState.marketReports);
    const marketSnapshot = snapshotOf(marketInput);

    // 9. Aktualisierter Spielzustand
    const updatedGameState = {
      ...gameState,
      models: modelsAfterSales,
      revenueHistory: [...(gameState.revenueHistory ?? []), totalRevenue].slice(-4),
      staff: StaffService.afterPayday(team, cashAfterOps >= 0),
      loans,
      customChips: newCustomChip
        ? [...(gameState.customChips ?? []), newCustomChip]
        : (gameState.customChips ?? []),
      totalResearchSpent: totalResearchSpent,
      // Notkredit-Marker: einmal pro Partie. Persistiert auch über Save-Loads.
      emergencyLoanUsed: gameState.emergencyLoanUsed || emergencyLoanGranted,
      unitHistory,
      rivalUnitHistory,
      owners: advanceOwners(gameState.owners, relevantModels.map(m => ({ family: familyOf(m), units: market.units[Market.PLAYER_ID][m.id] }))),
      profitHistory,
      stockBookValue,
      clearanceIncome: 0,
      capacity: CapacityRules.advanceCapacity(capacity, booking),
      capacityPlan: undefined,
      supply: Supply.advanceContract(gameState.supply, signed),
      supplyPlan: undefined,
      marketReports: [...(gameState.marketReports ?? []), marketReport].slice(-4),
      marketSnapshot,
      lastSupportCoverage: scale.supportCoverage,
      megaProjects: megaRun.next,
      priceWars,
      competitors: nextCompetitors,
      company: {
        ...company,
        employees: staff.headcount,
        cash: cashAfterOps,
        marketShare: newMarketShare,
        reputation: newReputation,
        brandAwareness: newBrandAwareness,
        segmentReputation: newSegmentReputation,

        outstandingDebt,
        monthlyIncome: Math.round(totalRevenue / 3),
        monthlyExpenses: Math.round((totalExpensesForReporting + loanCashOut) / 3),
        quarterlyProfit: totalProfit,
        quarterlyRevenue: totalRevenue,
        lastQuarterExpenses: { ...quarterlyExpenses, loanPayments: loanCashOut },
        lastQuarterCostOfSales: Math.round(quarterlyExpenses.productCosts - stockChange),
        lastQuarterNetCashFlow: netCashFlow,
        lastQuarterLicenseIncome: megaFx.licenseIncome,
      },
    };

    // 10. Hauptversammlung: Jahresziele der Investoren abrechnen und neue setzen.
    let meeting: import('@/lib/game/Investors').GoalResult[] = [];
    if (gameState.quarter === 4) {
      const { annualMeeting } = await import('@/lib/game/Investors');
      const held = annualMeeting(updatedGameState);
      updatedGameState.vcRounds = held.vcRounds;
      meeting = held.results;
    }

    const quarterResults = {
      totalRevenue,
      totalProfit,
      totalGrossProfit,
      totalUnitsSold,
      modelResults,
      profitMargin: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
      expenses: { ...quarterlyExpenses, loanPayments: loanCashOut },
      licenseIncome: megaFx.licenseIncome,
      netCashFlow,
      cashBefore: company.cash,
      developmentSpent,
      clearanceIncome,
      stock: { value: stockBookValue, change: stockChange },
      production: {
        cost: productionCosts, limitedBy: production.limitedBy,
        credit: { ...creditTerms, ...creditUse },
      },
      capacity: {
        now: capacity, units: CapacityRules.capacityUnits(capacity), ordered,
        used: built, cost: capacityCost,
        /** Fürs nächste Quartal. */
        booking, recommended: recommendedBooking, limit: CapacityRules.bookingLimit(capacity),
        payback: CapacityRules.linePayback(
          capacity, unitHistory, listMaterial * production.partsIndex, gameState.year,
        ),
      },
      supply: {
        market: parts, contract: gameState.supply ?? null, shortfall,
        /** Preisindex dieser Produktion samt eigener Chipfabrik (für Kosten und Preisempfehlung). */
        index: production.partsIndex, costFactor: production.partsIndex * megaFx.bomMultiplier,
        available: Supply.partsAvailable(gameState.supply, parts, prevUnitHistory),
        offer: supplyOffer, advice: Supply.contractAdvice(parts), canSign: listMaterial > 0 && Supply.canSign(gameState.supply),
        material: Math.round(listMaterial), signed: signed?.units ?? null,
        recommended: Supply.recommendContract(prevUnitHistory, parts), limit: Supply.contractLimit(prevUnitHistory),
      },
      /** Vorquartal zum Vergleich; fehlt im ersten Quartal. */
      previous: company.lastQuarterExpenses && {
        revenue: company.quarterlyRevenue ?? 0,
        licenseIncome: company.lastQuarterLicenseIncome ?? 0,
        expenses: company.lastQuarterExpenses,
        netCashFlow: company.lastQuarterNetCashFlow ?? 0,
      },
      marketShare: newMarketShare,
      marketShareChange,
      reputation: newReputation,
      reputationChange,
      marketEventMultipliers: { bomMultiplier, demandMultiplier, segmentDemandMultiplier },
      activeCrises: activeCrisisKeys,
      crisisEffect: { demand: crisisState.demandMultiplier - 1, parts: crisisState.bomMultiplier - 1, supply: crisisState.supplyShare - 1 },
      activeWorldEvents,
      effectiveBudget,
      segmentReputation: newSegmentReputation,
      brandAwareness: newBrandAwareness,
      market: { buyers: market.buyers, undecided: market.undecided },

      loanInfo: { paid: loanCashOut, interest: loanInterest, defaults: loanRun.defaults, called: loanRun.cancellations, outstandingDebt },
      investorGoals: meeting,
      emergencyLoanGranted,
      bankruptcy: triggeredBankruptcy,
      lateGame: {
        scale,
        licenseIncome: megaFx.licenseIncome,
        activeDisruptions: diff.rivalsFightBack ? LateGame.activeDisruptions(gameState.year, gameState.quarter) : [],
        activePriceWars: LateGame.activePriceWars(prevPriceWars, gameState.year, gameState.quarter),
        newPriceWar,
      },
    };

    // Bei Bankrott: GameEnd-Condition mit aussagekräftigem Text zurückgeben.
    const bankruptcyEnd = triggeredBankruptcy ? {
      isGameEnded: true,
      outcome: 'bankrupt',
      bankruptcy: { quarter: gameState.quarter, year: gameState.year, limit: diff.bankruptcyCashThreshold },
      finalResults: {
        playerRank: 99,
        companyValue: playerValue(updatedGameState).total,
        ranking: [],
        finalMarketShare: newMarketShare,
        totalRevenue: (gameState.totalRevenue || 0) + totalRevenue,
        customChipsCount: updatedGameState.customChips.length,
      },
    } as GameEndCondition : undefined;

    // Das letzte Quartal wird gespielt und zählt — erst danach endet die Partie.
    const isFinalQuarter = gameState.year === FINAL_YEAR && gameState.quarter >= FINAL_QUARTER;
    const finalShares = isFinalQuarter
      ? trailingShares(unitHistory, rivalUnitHistory)
      : null;
    const timeEnd = finalShares
      ? this.calculateFinalResults(
          { ...updatedGameState, totalRevenue: (gameState.totalRevenue || 0) + totalRevenue }, finalShares,
          withShares(nextCompetitors, finalShares))
      : undefined;

    return {
      updatedGameState,
      quarterResults,
      // Anteile zeigen das zuletzt abgeschlossene Quartal (am Ende: das Schlussjahr).
      updatedCompetitors: withShares(nextCompetitors, finalShares ?? shares),

      newCustomChip,
      newsEvents,
      marketData: marketReport,
      gameEndCondition: bankruptcyEnd ?? timeEnd,
    };
  }

  /** Schlusswertung: Rang nach Firmenwert. Der Marktanteil wird nur angezeigt. */
  static calculateFinalResults(gameState: any, shares: MarketShares, competitors: Competitor[]): GameEndCondition {
    const playerMarketShare = shares.player;
    const ranking = valueRanking({ ...gameState, company: { ...gameState.company, marketShare: playerMarketShare } }, competitors);
    const playerRank = ranking.findIndex(r => r.id === PLAYER_ID) + 1;
    
    const outcome = playerRank === 1 ? 'win' : playerRank <= 3 ? 'podium' : 'other';

    return {
      isGameEnded: true,
      outcome,
      finalResults: {
        playerRank,
        companyValue: playerValue(gameState).total,
        ranking,
        finalMarketShare: playerMarketShare,
        totalRevenue: gameState.totalRevenue || 0,
        customChipsCount: gameState.customChips?.length || 0
      }
    };
  }

  static getRandomMarketEvent(): MarketEvent | null {
    if (Math.random() < 0.2) { // 20% chance per quarter
      return MARKET_EVENTS[Math.floor(Math.random() * MARKET_EVENTS.length)];
    }
    return null;
  }

  /**
   * Berechnet Obsoleszenz-Info für Modelle
   */
  static calculateObsolescenceInfo(
    releaseYear: number, 
    releaseQuarter: number, 
    currentYear: number, 
    currentQuarter: number
  ): { factor: number; quarters: number } {
    const quartersSinceRelease = (currentYear - releaseYear) * 4 + (currentQuarter - releaseQuarter);
    const factor = Math.pow(0.9, Math.max(0, quartersSinceRelease));
    return { factor, quarters: quartersSinceRelease };
  }

  // Legacy compatibility function
  static checkForNewHardware(
    previousResearchBudget: number,
    currentResearchBudget: number,
    year: number,
    quarter: number,
    announcedHardware: any[]
  ): any[] {
    // Placeholder for hardware announcements
    return [];
  }
}