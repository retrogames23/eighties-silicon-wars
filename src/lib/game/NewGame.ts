// Der eine Startzustand einer neuen Partie (Neues Spiel UND Neustart).

import type { Competitor, CustomChip, MarketEvent } from "@/lib/game/GameMechanics";
import type { ComputerModel } from "@/types/ComputerModel";
import type { Budget } from "@/lib/game/BudgetRules";
import type { MegaProjects, PriceWar } from "@/lib/game/LateGame";
import { generateSeedSalt, type LoadGuardState } from "@/lib/game/AntiExploit";
import { DEFAULT_DIFFICULTY, DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";
import { getCompetitorsAt } from "@/lib/game/CompetitorAI";
import type { RivalUnitHistory } from "@/lib/game/MarketShare";
import { emptyPlaythrough, type PlaythroughData } from "@/lib/game/Playthrough";
import { CompetitorsService } from "@/services/CompetitorsService";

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
    outstandingDebt?: number;
    quarterlyRevenue?: number;
    hardwareIncome?: number;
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
  marketEvents: MarketEvent[];
  totalMarketSize: number;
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
  lastSupportCoverage?: number;
}

export function createNewGame(
  difficulty: DifficultyId = DEFAULT_DIFFICULTY, company: { name: string; logo: string } = { name: "", logo: "" },
): GameState {
  const profile = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES[DEFAULT_DIFFICULTY];
  return {
    ...emptyPlaythrough(),
    aiCompetitors: CompetitorsService.seed(),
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
    competitors: getCompetitorsAt(profile, 1983, 1),
    marketEvents: [],
    totalMarketSize: 1000000,
    customChips: [],
    totalRevenue: 0,
    revenueHistory: [],
    seedSalt: generateSeedSalt(),
    difficulty: profile.id,
    emergencyLoanUsed: false,
  };
}
