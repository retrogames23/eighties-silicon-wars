// Gemeinsame Typen der Spiellogik.
import type { RivalOrder } from "@/lib/game/BigOrders";
import type { Capacity } from "@/lib/game/Capacity";
import type { RankedCompany } from "@/lib/game/CompanyValue";
import type { Owners } from "@/lib/game/Family";
import type { MarketReport } from "@/lib/game/MarketReport";
import type { MegaProjects } from "@/lib/game/Projects";
import type { RivalBooks, RivalMove } from "@/lib/game/RivalTurn";
import type { SupplyContract } from "@/lib/game/Supply";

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
  /** Markenbild 0..1 (siehe Market.nextImage). */
  image?: number;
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
  /** Großauftrag, den die Firma in diesem Quartal liefert (siehe BigOrders.ts). */
  bigOrder?: RivalOrder;
  /** Fremde Chips, die die Firma verbauen darf, und Zahlungen aus Abkommen in diesem Quartal (siehe Pacts.ts). */
  chips?: CustomChip[];
  deals?: number;
  /** Davon einmalig: Wie beim Spieler zählt das zur Kasse, aber nicht zum laufenden Gewinn. */
  dealsOnce?: number;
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

export interface CustomChip {
  id: string;
  name: string;
  type: 'cpu' | 'gpu' | 'sound' | 'case';
  performance: number;
  cost: number;
  developedYear: number;
  developedQuarter: number;
  exclusiveToPlayer: boolean;
  /** Abgabe je Gerät an den Rivalen, von dem der Chip stammt (siehe Pacts.ts). */
  royalty?: number;
  from?: string;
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
