import type { PriceGoal } from "@/lib/game/PriceGoals";

// Centralized ComputerModel interface
export interface ComponentsSnapshot {
  cpu: string;
  gpu: string;
  memory: string;
  sound?: string;
  accessories?: string[];
  case: string;
}

export interface ComputerModel {
  // Core identifiers
  id: string;
  name: string; // Legacy field - becomes displayName
  displayName: string; // Current display name with revision info
  baseName: string; // Original name without revision suffix
  
  /** Produktfamilie: ID ihres ersten Geräts (siehe Family.ts); ohne Angabe ist es dieses. */
  family?: string;
  /** Quartal (quarterIndex), in dem das erste Gerät der Familie erschien. */
  familySince?: number;
  /** Generation innerhalb der Familie: 1, 2, 3 … */
  revision: number;
  revisedAtQuarter: number;
  revisedAtYear: number;
  componentsSnapshot: ComponentsSnapshot;
  
  // Hardware specifications
  cpu: string;
  gpu?: string;
  ram: string;
  sound?: string;
  soundchip?: string; // Legacy compatibility
  accessories?: string[];
  case?: {
    id: string;
    name: string;
    type: string;
    quality: number;
    design: number;
    price: number;
  };
  
  // Business data
  status: 'development' | 'released' | 'discontinued';
  price: number;
  /** Preisziel (PriceGoals.ts); ohne Angabe ist der Preis von Hand gesetzt. */
  priceGoal?: PriceGoal;
  sellingPrice?: number; // Alternative price field
  performance: number;
  developmentCost: number;
  developmentTime?: number;
  developmentProgress?: number;
  complexity?: number;
  
  // Sales data
  unitsSold: number;
  lifetimeRevenue?: number;
  lifetimeProfit?: number;
  lastQuarterUnitsSold?: number;
  /** Preis, zu dem das Gerät zuletzt verkauft wurde. */
  lastQuarterPrice?: number;
  lastQuarterRevenue?: number;
  lastQuarterProfit?: number;

  // Production
  /** Unverkaufte Geräte im Lager. */
  stock?: number;
  /** Lagerwert je Gerät. */
  stockCost?: number;
  /** Bestellte Stückzahl für dieses Quartal; ohne Angabe gilt die Empfehlung. */
  productionPlan?: number;
  releaseQuarter: number;
  releaseYear: number;
  
  // Market dynamics
  obsolescenceFactorCurrent?: number;
  quartersSinceRelease?: number;
  marketShare?: number;
  
  // Features
  hasMouseSupport?: boolean;
  hasNetworkSupport?: boolean;
  
  // Additional metadata
  createdAt?: Date;
  updatedAt?: Date;
}

export class ModelRevisionManager {
  /**
   * Migrates existing models to revision system (revision = 1)
   */
  static migrateExistingModels(models: any[]): ComputerModel[] {
    return models.map(model => ({
      ...model,
      revision: 1,
      baseName: model.name,
      displayName: model.name,
      revisedAtQuarter: model.releaseQuarter || 1,
      revisedAtYear: model.releaseYear || 1983,
      componentsSnapshot: {
        cpu: model.cpu || 'Unknown',
        gpu: model.gpu || model.soundchip || 'Unknown',
        memory: model.ram || 'Unknown',
        sound: model.sound || model.soundchip || 'PC Speaker',
        accessories: model.accessories || [],
        case: model.case?.name || 'Standard Case'
      },
      updatedAt: new Date()
    }));
  }
}
