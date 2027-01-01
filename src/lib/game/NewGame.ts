// Der eine Startzustand einer neuen Partie (Neues Spiel UND Neustart).

import type { Pacts } from "@/lib/game/Pacts";
import type { SupplyContract } from "@/lib/game/Supply";
import type { Capacity } from "@/lib/game/Capacity";
import type { BigOrders } from "@/lib/game/BigOrders";
import type { Owners } from "@/lib/game/Family";
import type { Competitor, CustomChip } from "@/lib/game/types";
import type { ComputerModel } from "@/types/ComputerModel";
import type { Budget } from "@/lib/game/BudgetRules";
import type { PriceWar } from "@/lib/game/LateGame";
import type { Chronicle } from "@/lib/game/Chronicle";
import type { MegaProjects } from "@/lib/game/Projects";
import { generateSeedSalt, type LoadGuardState } from "@/lib/game/AntiExploit";
import { DEFAULT_DIFFICULTY, DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";
import { seedRivals } from "@/lib/game/CompetitorAI";
import type { RivalUnitHistory } from "@/lib/game/MarketShare";
import type { MarketReport } from "@/lib/game/MarketReport";
import type { MarketSegment } from "@/lib/game/Market";
import type { MarketSnapshot, SalesAnalysis } from "@/lib/game/SalesAnalysis";
import { emptyPlaythrough, type PlaythroughData } from "@/lib/game/Playthrough";

export interface GameState extends PlaythroughData {
  company: {
    name: string;
    logo: string;
    cash: number;
    employees: number;
    reputation: number;
    marketShare: number;
    monthlyIncome: number;
    monthlyExpenses: number;
    brandAwareness?: number;
    /** Ruf je Zielgruppe (0..100); ohne Angabe gilt `reputation`. */
    segmentReputation?: Partial<Record<MarketSegment, number>>;
    /** Markenbild (0..1, siehe Market.nextImage). */
    brandImage?: number;
    outstandingDebt?: number;
    quarterlyRevenue?: number;
    hardwareIncome?: number;
    /** Ausgaben des letzten Quartals nach Posten. */
    lastQuarterExpenses?: Record<string, number>;
    /** Davon aus Großaufträgen (Teil von quarterlyRevenue). */
    orderIncome?: number;
    /** Einmaliges Geld eines Rivalen für einen Chip (nicht in quarterlyRevenue). */
    chipFee?: number;
    additionalRevenue?: {
      softwareLicenses: { games: number; office: number };
      supportService: { b2c: number; b2b: number };
    };
  };
  quarter: number;
  year: number;
  models: ComputerModel[];
  budget: Budget;
  competitors: Competitor[];
  customChips: CustomChip[];
  totalRevenue: number;
  /** Umsätze der letzten vier Quartale (neuestes zuletzt) — Grundlage der Kreditprüfung. */
  revenueHistory?: number[];
  /** Anti-Save-Scum: stabiler RNG-Salt pro Spielstart. */
  seedSalt?: string;
  /** Anti-Save-Scum: Lade-Zähler pro Quartal. */
  loadGuard?: LoadGuardState;
  /** Gewählter Schwierigkeitsgrad (siehe Difficulty.ts). Legacy-Saves → "easy". */
  difficulty?: DifficultyId;
  /** Wurde der einmalige Notkredit bereits in Anspruch genommen? */
  emergencyLoanUsed?: boolean;
  /** Late-Game-Zustand (siehe LateGame.ts). */
  megaProjects?: MegaProjects;
  priceWars?: PriceWar[];
  unitHistory?: number[];
  /** Verkäufe je Rivale, ältestes Quartal zuerst. */
  rivalUnitHistory?: RivalUnitHistory;
  /** Benutzte eigene Geräte je Produktfamilie. */
  owners?: Owners;
  lastSupportCoverage?: number;
  /** Gewinne der letzten vier Quartale nach Entwicklungskosten und Zinsen (für den Firmenwert). */
  profitHistory?: number[];
  /** Lagerwert am Ende des letzten Quartals und Restposten-Erlös seither (für den Gewinn). */
  stockBookValue?: number;
  clearanceIncome?: number;
  /** Fertigungskapazität, Reservierung fürs nächste Quartal (sonst Empfehlung) und Betriebskredit. */
  capacity?: Capacity;
  capacityPlan?: number;
  operatingCredit?: boolean;
  /** Laufender Liefervertrag und Menge eines neuen, der nächstes Quartal beginnt. */
  supply?: SupplyContract;
  supplyPlan?: number;
  /** Anfrage und laufender Auftrag eines Großkunden. */
  bigOrders?: BigOrders;
  /** Angebot, laufender Vertrag und fremde Chips aus Abkommen. */
  pacts?: Pacts;
  /** Marktberichte der letzten vier Quartale, neuester zuletzt. */
  marketReports?: MarketReport[];
  /** Markt des letzten Quartals und warum sich die Verkäufe geändert haben. */
  marketSnapshot?: MarketSnapshot;
  salesAnalysis?: SalesAnalysis;
  /** Jahresberichte, Jahresziel und Summen für den Rückblick (siehe Chronicle.ts). */
  chronicle?: Chronicle;
  /** Geführtes erstes Jahr: was sich der Spieler schon angesehen hat (siehe Guide.ts). */
  guideSeen?: string[];
}

export function createNewGame(
  difficulty: DifficultyId = DEFAULT_DIFFICULTY, company: { name: string; logo: string } = { name: "", logo: "" },
): GameState {
  const profile = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES[DEFAULT_DIFFICULTY];
  return {
    ...emptyPlaythrough(),
    company: {
      ...company,
      cash: profile.startingCash,
      employees: 0,
      reputation: 50,
      marketShare: 0,
      monthlyIncome: 0,
      monthlyExpenses: 0,
      brandAwareness: 0,
    },
    quarter: 1,
    year: 1983,
    models: [],
    budget: { marketing: 0, development: 0, research: 0, support: 0 },
    competitors: seedRivals(profile),
    customChips: [],
    totalRevenue: 0,
    revenueHistory: [],
    seedSalt: generateSeedSalt(),
    difficulty: profile.id,
    emergencyLoanUsed: false,
  };
}
