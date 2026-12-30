// Game mechanics and AI competition logic
import { getNewsForQuarter } from '@/data/NewsEvents';
import { HardwareManager } from '@/utils/HardwareManager';
import { ModelStatusGuard } from '@/services/ModelStatusGuard';
import { quarterSeed, quarterRng } from '@/lib/game/rng';
import type { MarketShares } from '@/lib/game/MarketShare';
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
}

export interface CompetitorModel {
  name: string;
  price: number;
  performance: number;
  unitsSold: number;
  releaseQuarter: number;
  releaseYear: number;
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
  marketData: any;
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

export const INITIAL_COMPETITORS: Competitor[] = [
  {
    id: 'apple',
    name: 'Apple Computer',
    marketShare: 25,
    reputation: 80,
    marketingBudget: 500000,
    developmentBudget: 800000,
    models: [
      {
        name: 'Apple IIe',
        price: 1395,
        performance: 65,
        unitsSold: 15000,
        releaseQuarter: 1,
        releaseYear: 1983
      }
    ]
  },
  {
    id: 'commodore',
    name: 'Commodore',
    marketShare: 30,
    reputation: 75,
    marketingBudget: 400000,
    developmentBudget: 600000,
    models: [
      {
        name: 'Commodore 64',
        price: 595,
        performance: 55,
        unitsSold: 25000,
        releaseQuarter: 4,
        releaseYear: 1982
      }
    ]
  },
  {
    id: 'ibm',
    name: 'IBM',
    marketShare: 20,
    reputation: 90,
    marketingBudget: 800000,
    developmentBudget: 1200000,
    models: [
      {
        name: 'IBM PC XT',
        price: 4995,
        performance: 85,
        unitsSold: 8000,
        releaseQuarter: 1,
        releaseYear: 1983
      }
    ]
  },
  {
    id: 'atari',
    name: 'Atari',
    marketShare: 15,
    reputation: 60,
    marketingBudget: 300000,
    developmentBudget: 400000,
    models: [
      {
        name: 'Atari 800XL',
        price: 899,
        performance: 50,
        unitsSold: 12000,
        releaseQuarter: 2,
        releaseYear: 1983
      }
    ]
  }
];

// Market events that can occur with enhanced dynamics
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
    const marketEquivalent = this.getBestMarketHardware(chipType, year);
    const customPerformance = Math.round(marketEquivalent.performance * (1.2 + (totalResearchSpent / 1000000) * 0.3)); // 20-50% bessere Performance
    const customCost = Math.round(marketEquivalent.cost * (0.7 - (totalResearchSpent / 1000000) * 0.1)); // 30-40% günstiger
    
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
   */
  static async processQuarterTurn(gameState: any, competitorsInput: Competitor[]): Promise<QuarterTurnResult> {
    const { budget, models, company } = gameState;
    
    // Difficulty-Profil aus dem GameState lesen (Legacy-Saves → "easy").
    const { getDifficultyFromGameState, getActiveCrises, aiPressureAt } = await import('@/lib/game/Difficulty');
    const { getCompetitorsAt } = await import('@/lib/game/CompetitorAI');
    const { quarterShares, trailingShares, withShares } = await import('@/lib/game/MarketShare');
    const diff = getDifficultyFromGameState(gameState);

    // Konkurrenz ist kein eingefrorenes Array mehr: Das Feld wird deterministisch
    // aus (Jahr, Quartal, Difficulty) erzeugt — inkl. neuer Produktgenerationen.
    const competitors: Competitor[] = getCompetitorsAt(diff, gameState.year, gameState.quarter);
    void competitorsInput;


    // 1. Spielstand von nach dem Spielende: nichts mehr zu rechnen.
    if (gameState.year > FINAL_YEAR) {
      const shares = trailingShares(gameState.unitHistory ?? [], diff, FINAL_YEAR, FINAL_QUARTER);
      return {
        updatedGameState: gameState,
        quarterResults: null,
        updatedCompetitors: withShares(competitors, shares),
        gameEndCondition: this.calculateFinalResults(gameState, shares),
        newsEvents: [],
        marketData: {}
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
    let totalGrossProfit = 0;
    let totalProductCosts = 0;
    let totalUnitsSold = 0;
    const modelResults: any[] = [];
    const salesByModelId = new Map<string, { unitsSold: number; revenue: number; profit: number }>();

    // 5b. KI-Welt-Events (LLM-Narrativ, geclampt) → Sim-Multiplikatoren.
    //     Das LLM liefert nur Stärke/Segmente; die Wirkung rechnet worldEventsToSimEffects.
    const activeWorldEvents = eventsInEffect(gameState.worldEvents);
    const { worldEventsToSimEffects } = await import('@/lib/game/WorldDirector');
    const worldFx = worldEventsToSimEffects(activeWorldEvents);
    let bomMultiplier = worldFx.bomMultiplier;
    let demandMultiplier = 1;
    const segmentDemandMultiplier: Partial<Record<'gamer' | 'business' | 'workstation', number>> = worldFx.segmentDemandMultiplier;

    // 5b-2. Deterministischer Krisenkalender (Single Source für Live-Spiel und
    //       Headless-Balance-Runner). Wirkt zusätzlich zu LLM-/DB-Events.
    const crisisState = getActiveCrises(diff, gameState.year, gameState.quarter);
    demandMultiplier *= crisisState.demandMultiplier;
    bomMultiplier *= crisisState.bomMultiplier;
    const activeCrisisKeys = crisisState.active.map(c => c.key);

    // 5c. KI-Konkurrenz-Druck pro Segment: Basisdruck aus dem Difficulty-Profil
    //     (rampt über die Partie hoch) plus Aktionen der lebenden Personas.
    const baselinePressure = aiPressureAt(diff, gameState.year);
    const aiCompetitorPressure: Partial<Record<'gamer' | 'business' | 'workstation', number>> = {
      ...baselinePressure,
    };
    for (const seg of ['gamer', 'business', 'workstation'] as const) {
      let pressure = 0;
      for (const c of gameState.aiCompetitors ?? []) {
        const shareWeight = Math.min(0.4, (c.market_share || 0) / 100);
        const targetsMe = c.last_action?.target_segment === seg ? 1.0 : 0.35;
        const intensity = Math.min(3, c.last_action?.intensity ?? 1) / 3;
        pressure += shareWeight * targetsMe * (0.5 + 0.5 * intensity);
      }
      // Personas wirken nur noch halb so stark — echte Konkurrenzprodukte
      // tragen jetzt den Hauptteil des Wettbewerbsdrucks.
      aiCompetitorPressure[seg] = Math.min(
        diff.aiPressureCeiling,
        (baselinePressure[seg] ?? 0) + pressure * 0.5,
      );
    }

    // 5c-2. Late-Game: Großprojekte, Disruptionen, Preiskriege (deterministisch).
    const LateGame = await import('@/lib/game/LateGame');
    const prevPriceWars: import('@/lib/game/LateGame').PriceWar[] = gameState.priceWars ?? [];
    const megaRun = LateGame.advanceMegaProjects(
      gameState.megaProjects ?? {}, gameState.year,
      ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence).length,
    );
    const megaFx = megaRun.effects;
    bomMultiplier *= megaFx.bomMultiplier;
    demandMultiplier *= megaFx.demandMultiplier;
    const threats = LateGame.computeMarketThreats(
      gameState.year, gameState.quarter, diff.aiPressureCeiling > 0 ? diff.aiAggression : 0, prevPriceWars, megaFx.priceWarDampen,
    );
    for (const seg of ['gamer', 'business', 'workstation'] as const) {
      aiCompetitorPressure[seg] = Math.min(0.75,
        ((aiCompetitorPressure[seg] ?? 0) + threats.pressure[seg]) * megaFx.pressureMultiplier);
    }



    // 5d. Deterministischer Quartals-Seed (Anti-Save-Scumming) inkl. Spiel-Salt.
    const rngSeed = quarterSeed(null, gameState.year, gameState.quarter, gameState.seedSalt);


    // Brand-Awareness aus Vorquartal (Persistent), 0 falls erstes Quartal.
    const prevBrandAwareness: number = company.brandAwareness ?? 0;
    let newBrandAwareness = prevBrandAwareness;

    // Segment-Reputation: Marken werden pro Zielgruppe wahrgenommen. Wer sich
    // konsequent auf ein Segment fokussiert, baut dort Bindung auf.
    const SEGMENTS = ['gamer', 'business', 'workstation'] as const;
    const prevSegmentReputation: Record<string, number> = {
      gamer: company.segmentReputation?.gamer ?? company.reputation ?? 50,
      business: company.segmentReputation?.business ?? company.reputation ?? 50,
      workstation: company.segmentReputation?.workstation ?? company.reputation ?? 50,
    };
    const segmentUnits: Record<string, number> = { gamer: 0, business: 0, workstation: 0 };


    try {
      const { EconomyModel } = await import('@/components/EconomyModel');
      const relevantModels = ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence);
      const activeModelCount = relevantModels.length;

      // 5b. Portfolio-Appeal je Segment vorab berechnen → Anteile (Kannibalisierung).
      const segments = ['gamer', 'business', 'workstation'] as const;
      const segmentAppeal: Record<string, { model: any; appeal: number }[]> = {
        gamer: [], business: [], workstation: [],
      };
      for (const m of relevantModels) {
        // Ein veraltetes Gerät, das kaum noch jemand kauft, darf dem Nachfolger
        // auch kaum Käufer wegnehmen (früher zählte es mit voller Stärke).
        const freshness = EconomyModel.calculateObsolescenceFactor(
          m.releaseYear, m.releaseQuarter, gameState.year, gameState.quarter,
        ) * EconomyModel.calculateGenerationFactor(m, gameState.year, gameState.quarter);
        for (const seg of segments) {
          const appeal = EconomyModel.calculateSegmentAppeal(m, seg, gameState.year, gameState.quarter);
          const maxPrice = EconomyModel.getSegmentMaxPrice(seg, gameState.year, gameState.quarter);
          const elasticity = EconomyModel.calculatePriceElasticity(m.price, maxPrice, seg);
          segmentAppeal[seg].push({ model: m, appeal: appeal * elasticity * freshness });
        }
      }
      const segmentTotals: Record<string, number> = {};
      for (const seg of segments) {
        segmentTotals[seg] = segmentAppeal[seg].reduce((s, x) => s + x.appeal, 0);
      }

      for (const model of relevantModels) {
        const segmentShareOverride: Partial<Record<typeof segments[number], number>> = {};
        for (const seg of segments) {
          const total = segmentTotals[seg];
          if (total > 0) {
            const own = segmentAppeal[seg].find(x => x.model === model)?.appeal ?? 0;
            segmentShareOverride[seg] = own / total;
          } else {
            segmentShareOverride[seg] = 0;
          }
        }

        const salesResult = EconomyModel.simulateModelSales(
          model,
          effectiveBudget.marketing,
          company.reputation,
          competitors,
          gameState.year,
          gameState.quarter,
          1000000,
          {
            bomMultiplier, demandMultiplier, segmentDemandMultiplier, segmentShareOverride,
            rngSeed, aiCompetitorPressure,
            brandAwareness: prevBrandAwareness,
            activeModelCount,
            marketingSaturationPoint: diff.marketingSaturationPoint,
            segmentReputation: prevSegmentReputation as any,
          }
        );

        totalRevenue += salesResult.revenue;
        totalGrossProfit += salesResult.profitBreakdown.netProfit;
        totalProductCosts += Math.max(0, salesResult.revenue - salesResult.profitBreakdown.netProfit);
        totalUnitsSold += salesResult.unitsSold;
        for (const seg of SEGMENTS) {
          segmentUnits[seg] += salesResult.segmentBreakdown?.[seg]?.units ?? 0;
        }

        salesByModelId.set(model.id, {
          unitsSold: salesResult.unitsSold,
          revenue: salesResult.revenue,
          profit: salesResult.profitBreakdown.netProfit,
        });

        modelResults.push({
          modelId: model.id,
          modelName: model.name,
          unitsSold: salesResult.unitsSold,
          revenue: salesResult.revenue,
          price: model.price,
          profit: salesResult.profitBreakdown.netProfit,
          profitBreakdown: salesResult.profitBreakdown,
          demandFactors: salesResult.demandFactors,
        });
      }

      // Brand-Awareness-Update: Marketing baut auf, Inaktivität zerfällt.
      // Aufbau: bis +8 pro Quartal bei hohem Budget, Decay −5 ohne Marketing.
      const infl = Math.pow(1.03, Math.max(0, gameState.year - 1983));
      const buildup = Math.min(8, (effectiveBudget.marketing / (200000 * infl)) * 4);
      const decay = effectiveBudget.marketing < 50000 * infl ? 5 : 0;
      newBrandAwareness = Math.max(0, Math.min(100, prevBrandAwareness + buildup - decay));
    } catch (error) {
      console.warn('⚠️ EconomyModel not available, fallback sales = 0 (modelle müssen korrekt definiert sein)', error);
      // Kein RNG-basierter Fallback mehr — verhindert Phantom-Umsatz.
      for (const model of ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence)) {
        modelResults.push({
          modelName: model.name,
          unitsSold: 0,
          revenue: 0,
          price: model.price,
          profit: 0,
        });
      }
    }

    const modelsAfterSales = modelsWithObsolescence.map(model => {
      const sales = salesByModelId.get(model.id);
      if (!sales) return model;

      return {
        ...model,
        unitsSold: (model.unitsSold || 0) + sales.unitsSold,
        lifetimeRevenue: (model.lifetimeRevenue || 0) + sales.revenue,
        lifetimeProfit: (model.lifetimeProfit || 0) + sales.profit,
        lastQuarterUnitsSold: sales.unitsSold,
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
    let salaries = staff.headcount > 0 ? staff.totalSalary : Math.round(founderSalaryPerQuarter * inflation);
    // Portfolio-Wartungskosten: $3k/Quartal je aktivem Modell (Support, Lager).
    const activeModelsCount = ModelStatusGuard.getMarketRelevantModels(modelsWithObsolescence).length;
    const rawPortfolioMaintenance = Math.round(activeModelsCount * 3000 * inflation);
    // Mindest-Overhead: gesenkt, damit kleine Teams überleben.
    const rawFixedOverhead = Math.round((10000 + employeeCount * 1000) * inflation);
    // Schwierigkeits-Multiplikator auf alle Fixkosten (Gehälter, Portfolio, Overhead).
    // easy 1.00 / normal 1.10 / hard 1.25.
    const fcm = diff.fixedCostMultiplier;
    salaries = Math.round(salaries * fcm);
    const portfolioMaintenance = Math.round(rawPortfolioMaintenance * fcm);
    const fixedOverhead = Math.round(rawFixedOverhead * fcm);

    // Skalierungskosten (Garantie, Bürokratie, Portfolio-Komplexität).
    const unitHistory: number[] = [...(gameState.unitHistory ?? []), totalUnitsSold].slice(-LateGame.WARRANTY_QUARTERS);
    const scale = LateGame.computeScaleCosts({
      year: gameState.year,
      unitHistory,
      supportBudget: effectiveBudget.support,
      employees: employeeCount,
      quarterRevenue: totalRevenue,
      activeModels: activeModelsCount,
      periodCostBase: salaries + fixedOverhead + portfolioMaintenance,
    });

    const quarterlyExpenses = {
      productCosts: Math.round(totalProductCosts),
      marketing: budget.marketing,
      development: budget.development,
      research: budget.research,
      support: budget.support ?? 0,
      salaries,
      portfolioMaintenance,
      fixedOverhead,
      warranty: Math.round(scale.warrantyCost * fcm),
      bureaucracy: Math.round(scale.bureaucracyCost * fcm),
      portfolioComplexity: scale.portfolioComplexityCost,
      megaProjects: megaFx.buildCost + megaFx.upkeep,
      overdraftInterest: Math.round(Math.max(0, -company.cash) * OVERDRAFT_RATE_PER_QUARTER),
    };
    const totalPeriodExpenses = Object.values(quarterlyExpenses).reduce((sum, exp) => sum + exp, 0) - quarterlyExpenses.productCosts - megaFx.licenseIncome;
    const totalExpensesForReporting = Math.round(totalProductCosts + totalPeriodExpenses);

    // 7. Cash = Bruttogewinn aus Verkäufen − Periodenkosten.
    let totalProfit = totalGrossProfit - totalPeriodExpenses;
    let cashAfterOps = company.cash + totalProfit;

    // 7b. Kreditraten. Nach drei verpassten Raten zieht die Bank die Restschuld ein.
    const loanRun = LoanService.processQuarterPayments(gameState.loans, cashAfterOps);
    let loans = loanRun.loans;
    const loanCashOut = loanRun.totalPaid;
    cashAfterOps -= loanCashOut;
    let outstandingDebt = LoanService.outstandingDebt(loans);
    const netCashFlow = cashAfterOps - company.cash;

    // 8. Marktanteil und Reputation Updates (inkl. Kredit-Default-Schaden).
    const stateWithSales = { ...gameState, models: modelsAfterSales };
    const shares = quarterShares(totalUnitsSold, competitors);
    const newMarketShare = shares.player;
    const marketShareChange = newMarketShare - (company.marketShare || 0);
    // Der Ruf folgt dem Anteil der letzten vier Quartale: Ein Einzelquartal
    // schwankt schon durch Saison und Produktstarts der Rivalen zu stark.
    const [prevYear, prevQuarter] = gameState.quarter === 1 ? [gameState.year - 1, 4] : [gameState.year, gameState.quarter - 1];
    const yearShareChange = trailingShares(unitHistory, diff, gameState.year, gameState.quarter).player
      - trailingShares(gameState.unitHistory ?? [], diff, prevYear, prevQuarter).player;

    // Anti-Exploit: Per-Quartal-Cap auf Reputations-Änderung (kein Snowball aus Mega-Quartal).
    const { clampReputationDelta } = await import('@/lib/game/AntiExploit');
    // Schwierigkeit verstärkt Reputations-Verluste, nicht aber -Gewinne.
    const baseRepDelta = (modelResults.length > 0 ? 2 : -1) + yearShareChange + loanRun.reputationDelta + scale.reputationDelta;
    const newPriceWar = LateGame.maybeStartPriceWar(
      gameState.year, gameState.quarter, diff.aiPressureCeiling > 0 ? diff.aiAggression : 0, newMarketShare,
      segmentUnits as Record<'gamer' | 'business' | 'workstation', number>, prevPriceWars,
    );
    const rawRepDelta = baseRepDelta < 0 ? baseRepDelta * diff.reputationLossMultiplier : baseRepDelta;
    const cappedRepDelta = clampReputationDelta(rawRepDelta);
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
      lastSupportCoverage: scale.supportCoverage,
      megaProjects: megaRun.next,
      priceWars: [...prevPriceWars, ...(newPriceWar ? [newPriceWar] : [])].slice(-6),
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
        lastQuarterNetCashFlow: netCashFlow,
      },
    };

    const quarterResults = {
      totalRevenue,
      totalProfit,
      totalGrossProfit,
      totalUnitsSold,
      modelResults,
      profitMargin: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
      expenses: { ...quarterlyExpenses, loanPayments: loanCashOut },
      netCashFlow,
      marketShare: newMarketShare,
      marketShareChange,
      reputation: newReputation,
      reputationChange,
      marketEventMultipliers: { bomMultiplier, demandMultiplier, segmentDemandMultiplier },
      activeCrises: activeCrisisKeys,
      activeWorldEvents,
      effectiveBudget,
      segmentReputation: newSegmentReputation,

      loanInfo: { paid: loanCashOut, defaults: loanRun.defaults, called: loanRun.cancellations, outstandingDebt },
      emergencyLoanGranted,
      bankruptcy: triggeredBankruptcy,
      lateGame: {
        scale,
        licenseIncome: megaFx.licenseIncome,
        activeDisruptions: threats.activeDisruptions,
        activePriceWars: threats.activePriceWars,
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
        finalMarketShare: newMarketShare,
        totalRevenue: (gameState.totalRevenue || 0) + totalRevenue,
        customChipsCount: updatedGameState.customChips.length,
      },
    } as GameEndCondition : undefined;

    // Das letzte Quartal wird gespielt und zählt — erst danach endet die Partie.
    const isFinalQuarter = gameState.year === FINAL_YEAR && gameState.quarter >= FINAL_QUARTER;
    const finalShares = isFinalQuarter
      ? trailingShares(unitHistory, diff, gameState.year, gameState.quarter)
      : null;
    const timeEnd = finalShares
      ? this.calculateFinalResults(
          { ...updatedGameState, totalRevenue: (gameState.totalRevenue || 0) + totalRevenue }, finalShares)
      : undefined;

    return {
      updatedGameState,
      quarterResults,
      // Nächstes Quartal: Roster deterministisch neu erzeugen (neue Releases,
      // auslaufende Modelle, verschobene Marktanteile).
      // Anteile zeigen das zuletzt abgeschlossene Quartal (am Ende: das Schlussjahr).
      updatedCompetitors: withShares(getCompetitorsAt(
        diff,
        gameState.quarter === 4 ? gameState.year + 1 : gameState.year,
        gameState.quarter === 4 ? 1 : gameState.quarter + 1,
      ), finalShares ?? shares),

      newCustomChip,
      newsEvents,
      marketData: this.generateMarketData(stateWithSales, competitors, modelResults),
      gameEndCondition: bankruptcyEnd ?? timeEnd,
    };
  }

  /**
   * KI-Konkurrenten skalieren mit der Zeit: Preise (Inflation) und Performance
   * (Tech-Fortschritt) wachsen mit dem Jahr. Verhindert, dass alte Modelle
   * 1990 noch zu 1983-Preisen den Markt dominieren.
   */
  static updateCompetitorsForYear(competitors: Competitor[], year: number): Competitor[] {
    const yearsSince = Math.max(0, year - 1983);
    const inflation = Math.pow(1.03, yearsSince);
    const techGrowth = 1 + yearsSince * 0.05;
    return competitors.map(c => ({
      ...c,
      models: c.models.map(m => {
        const ageQuarters = (year - m.releaseYear) * 4;
        // Modelle älter als 8 Quartale veralten und werden günstiger / verkaufen weniger.
        const obsolescence = Math.max(0.4, 1 - ageQuarters * 0.04);
        return {
          ...m,
          price: Math.round(m.price * inflation * obsolescence),
          performance: Math.min(100, Math.round(m.performance * Math.min(1.4, techGrowth))),
        };
      }),
    }));
  }

  // Legacy fallback-Funktion für Kompatibilität
  static calculateModelSales(
    model: any,
    marketingBudget: number,
    playerReputation: number,
    totalMarketSize: number,
    currentQuarter: number,
    currentYear: number,
    competitorModels: CompetitorModel[]
  ) {
    console.log(`⚠️ [GameMechanics] Using legacy sales calculation. Consider migrating to EconomyModel.`);
    
    // Vereinfachte Berechnung für Kompatibilität
    const baseUnits = Math.floor(Math.random() * 800 + 200);
    const revenue = baseUnits * model.price;
    
    return {
      unitsSold: baseUnits,
      revenue,
      additionalRevenue: revenue * 0.1,
      segmentBreakdown: {
        gamer: baseUnits * 0.6,
        business: baseUnits * 0.3,
        workstation: baseUnits * 0.1
      }
    };
  }

  /** Schlusswertung: Rang nach Marktanteil im letzten Geschäftsjahr. */
  static calculateFinalResults(gameState: any, shares: MarketShares): GameEndCondition {
    const playerMarketShare = shares.player;
    const playerRank = Object.values(shares.rivals).filter(r => r > playerMarketShare).length + 1;
    
    const outcome = playerRank === 1 ? 'win' : playerRank <= 3 ? 'podium' : 'other';

    return {
      isGameEnded: true,
      outcome,
      finalResults: {
        playerRank,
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
    const factor = Math.max(0.2, 1.0 - (quartersSinceRelease * 0.15));
    return { factor, quarters: quartersSinceRelease };
  }

  static generateMarketData(gameState: any, competitors: Competitor[], modelResults: any[]): any {
    // Calculate total market size growth
    const baseMarketSize = 5000000; // $5M base market
    const yearGrowth = (gameState.year - 1983) * 0.3; // 30% growth per year
    const totalMarketSize = Math.floor(baseMarketSize * (1 + yearGrowth));
    const marketGrowth = yearGrowth > 0 ? 0.3 : 0.15; // Growth rate
    
    // Top computers in the market (player + competitors)
    const topComputers: any[] = [];
    
    // Add player models
    modelResults.forEach(result => {
      if (result.unitsSold > 0) {
        topComputers.push({
          name: result.modelName,
          company: gameState.company.name,
          unitsSold: result.unitsSold,
          marketShare: (result.unitsSold / 100000) * 100 // Rough market share calc
        });
      }
    });
    
    // Add competitor models (simulated)
    competitors.forEach(comp => {
      comp.models.forEach(model => {
        if (model.unitsSold > 0) {
          topComputers.push({
            name: model.name,
            company: comp.name,
            unitsSold: model.unitsSold,
            marketShare: (model.unitsSold / 100000) * 100
          });
        }
      });
    });
    
    // Sort by units sold and take top 5
    topComputers.sort((a, b) => b.unitsSold - a.unitsSold);
    
    return {
      totalMarketSize,
      marketGrowth,
      topComputers: topComputers.slice(0, 5)
    };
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