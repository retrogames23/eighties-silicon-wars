// Automatische Spieler auf der ECHTEN Quartalsberechnung (kein Nachbau).
// Benutzt von strategies.test.ts und scripts/sim/playBots.ts.

import { GameMechanics, type GameEndCondition } from "@/lib/game";
import { DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";
import { emptyPlaythrough } from "@/lib/game/Playthrough";
import { buildModel, draftUnitCost } from "@/lib/game/ModelFactory";
import { recommendBudget, type Budget } from "@/lib/game/BudgetRules";
import { StaffService, type StaffRole } from "@/services/StaffService";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

export type Game = any;
export interface Bot {
  name: string;
  /** Entscheidungen vor der Runde; darf `g` verändern. */
  play: (g: Game, turn: number) => void;
}

const CASE = { id: "bot", name: "Bot Case", type: "gamer" as const, quality: 60, design: 60, price: 60 };

export function newGame(difficulty: DifficultyId, seedSalt = "bots"): Game {
  return {
    ...emptyPlaythrough(),
    company: { name: "Bot", cash: DIFFICULTY_PROFILES[difficulty].startingCash, reputation: 50, marketShare: 0, brandAwareness: 0, employees: 0 },
    quarter: 1, year: 1983, models: [], customChips: [], totalRevenue: 0,
    budget: { marketing: 0, development: 0, research: 0, support: 0 },
    seedSalt, difficulty,
  };
}

export function available(g: Game, type: HardwareComponent["type"], maxCost = Infinity): HardwareComponent[] {
  return HardwareManager.getAvailableComponents(g.year, g.quarter, g.customChips)
    .filter(c => c.type === type && c.available && c.cost <= maxCost)
    .sort((a, b) => b.performance - a.performance);
}

/** Startet eine Entwicklung wie die Werkbank — nur, wenn das Geld reicht. */
export function design(g: Game, parts: (HardwareComponent | undefined)[], price: number | ((unitCost: number) => number)): boolean {
  const components = parts.filter((p): p is HardwareComponent => !!p);
  const unitCost = draftUnitCost(components, CASE.price, g.year, g.quarter);
  const model = buildModel({
    name: `Bot ${g.models.length + 1}`, components, case: CASE, year: g.year, quarter: g.quarter,
    price: typeof price === "function" ? Math.round(price(unitCost)) : price,
  });
  if (model.developmentCost > g.company.cash) return false;
  g.models = [...g.models, model];
  g.company = { ...g.company, cash: g.company.cash - model.developmentCost };
  return true;
}

/** Stellt die besten Bewerber dieser Rollen ein, bis `perRole` erreicht ist. */
export function staffUp(g: Game, roles: StaffRole[], perRole = 1): void {
  const pool = StaffService.generateCandidates(g.year, g.quarter, g.seedSalt).sort((a, b) => b.skill - a.skill);
  for (const role of roles) {
    const have = g.staff.filter((s: any) => s.role === role).length;
    const pick = pool.find(c => c.role === role);
    if (have < perRole && pick) g.staff = [...g.staff, StaffService.hire(pick, g.year, g.quarter)];
  }
}

/** Nimmt Geräte vom Markt, die älter als `quarters` sind (wie "Einstellen" in der Oberfläche). */
export function retireOld(g: Game, quarters: number): void {
  const now = g.year * 4 + g.quarter;
  g.models = g.models.map((m: any) =>
    m.status === "released" && now - (m.releaseYear * 4 + m.releaseQuarter) > quarters ? { ...m, status: "discontinued" } : m);
}

/** Übernimmt die Budget-Empfehlung des Spiels. */
export function recommended(g: Game): Budget {
  return recommendBudget({
    cash: g.company.cash,
    lastQuarterRevenue: g.company.quarterlyRevenue ?? 0,
    hasActiveModels: g.models.some((m: any) => m.status !== "discontinued"),
    agg: StaffService.aggregate(g.staff),
  });
}

export interface RunResult {
  game: Game;
  end: GameEndCondition;
  turns: number;
  bankrupt: boolean;
  minCash: number;
  quarters: any[];
}

export async function playGame(bot: Bot, difficulty: DifficultyId, seedSalt?: string): Promise<RunResult> {
  let g = newGame(difficulty, seedSalt);
  let minCash = g.company.cash;
  const quarters: any[] = [];
  for (let turn = 0; turn < 60; turn++) {
    bot.play(g, turn);
    const r = await GameMechanics.processQuarterTurn(g, []);
    quarters.push({ year: g.year, quarter: g.quarter, ...r.quarterResults });
    g = {
      ...r.updatedGameState,
      quarter: g.quarter === 4 ? 1 : g.quarter + 1,
      year: g.quarter === 4 ? g.year + 1 : g.year,
      totalRevenue: g.totalRevenue + (r.quarterResults?.totalRevenue ?? 0),
    };
    minCash = Math.min(minCash, g.company.cash);
    if (r.gameEndCondition?.isGameEnded) {
      return { game: g, end: r.gameEndCondition, turns: turn + 1, bankrupt: !!r.quarterResults?.bankruptcy, minCash, quarters };
    }
  }
  throw new Error("Partie endet nicht");
}

const ALL: StaffRole[] = ["engineer", "marketer", "support", "researcher"];
const best = (g: Game, t: HardwareComponent["type"], max?: number) => available(g, t, max)[0];

/** Gutes Gerät mit Kostendeckel je Teil, Preis als Aufschlag auf die Materialkosten. */
const lineup = (g: Game, cap: number, markup: number) =>
  design(g, [best(g, "cpu", cap), best(g, "gpu", cap), best(g, "memory", cap), best(g, "sound", cap), best(g, "storage", Math.min(cap, 200))], c => c * markup);

const steady = (cap: (g: Game) => number, markup: number, every: number, team = 2): Bot["play"] => (g, turn) => {
  staffUp(g, ALL, turn < 4 ? 1 : team);
  if (turn % every === 0) lineup(g, cap(g), markup);
  retireOld(g, every);
  g.budget = recommended(g);
};

const starter = (g: Game) => [best(g, "cpu"), best(g, "gpu"), best(g, "memory"), best(g, "sound"), best(g, "storage")];

/** Strategien, die NICHT gewinnen dürfen. */
export const DEGENERATE_BOTS: Bot[] = [
  { name: "Nichts tun", play: () => {} },
  {
    name: "Ein Gerät 1983, danach nichts mehr",
    play: (g, turn) => {
      if (turn === 0) { staffUp(g, ALL); design(g, starter(g), 560); }
      g.budget = recommended(g);
    },
  },
  {
    name: "Fantasiepreis 100.000 $",
    play: (g, turn) => {
      staffUp(g, ALL);
      if (turn % 4 === 0) design(g, starter(g), 100_000);
      g.budget = recommended(g);
    },
  },
  {
    name: "Jedes Quartal dasselbe Gerät neu",
    play: (g, turn) => {
      if (turn === 0) staffUp(g, ALL);
      const old = (n: string) => HardwareManager.getAvailableComponents(1983, 1, []).find(c => c.name === n);
      design(g, [old("Zilog Z80"), old("MOS VIC"), old("16KB RAM"), old("Kassettenlaufwerk")], 560);
      g.budget = recommended(g);
    },
  },
];

/** Vernünftige, unterschiedliche Strategien. */
export const SENSIBLE_BOTS: Bot[] = [
  { name: "Massenmarkt: günstige Teile, jährlich neu", play: steady(g => 90 + (g.year - 1983) * 15, 1.9, 4) },
  { name: "Mittelklasse: solide Teile, jährlich neu", play: steady(g => 150 + (g.year - 1983) * 30, 2.0, 4) },
  { name: "Technikführer: beste Teile, jährlich neu", play: steady(() => Infinity, 1.8, 4) },
  { name: "Gemächlich: alle zwei Jahre ein Gerät", play: steady(g => 120 + (g.year - 1983) * 25, 1.9, 8) },
];
