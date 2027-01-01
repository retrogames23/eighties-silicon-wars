// Automatische Spieler auf der ECHTEN Quartalsberechnung (kein Nachbau).
// Benutzt von strategies.test.ts und scripts/sim/playBots.ts.

import { answerPact, knownChips, PACT_ANSWERS, pactOutlook, partsShelf, type PactAnswer } from "@/lib/game/Pacts";
import { GameMechanics, type GameEndCondition } from "@/lib/game";
import { DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";
import { emptyPlaythrough } from "@/lib/game/Playthrough";
import { adviseFamily, familyOf, familyOutlook } from "@/lib/game/Family";
import { baseBuyers, PRICE_HIKE_TOLERANCE, soloInterest, usualBuyers, type MarketSegment } from "@/lib/game/Market";
import { buildModel, draftSpec, draftUnitCost, priceGuide, withPrice } from "@/lib/game/ModelFactory";
import { followGoals, type PriceGoal } from "@/lib/game/PriceGoals";
import { COMPUTER_CASE_DEFS, isCaseAvailable } from "@/data/computerCases";
import { EconomyModel } from "@/components/EconomyModel";
import { capacityOf, lineCost, linePayback, lineUnits, orderLine, withBooking } from "@/lib/game/Capacity";
import { averageIndex, canSign, contractAdvice, contractLimit, partsMarket, recommendContract } from "@/lib/game/Supply";
import { buyBack, buybackCost, invest, openInvestors, type InvestorId } from "@/lib/game/Investors";
import { ACTIVE_STAKE, shareholders, stakeOf } from "@/lib/game/Shareholders";
import {
  bestProject, canStartProject, levelOf, MAX_LEVEL, MEGA_PROJECTS, playerProjectFirm, projectDef, startProject, type MegaProjectId,
} from "@/lib/game/Projects";
import { discontinue, withProduction } from "@/lib/game/Production";
import { quickBuild, type PresetKind } from "@/lib/game/QuickBuild";
import { recommendBudget, type Budget } from "@/lib/game/BudgetRules";
import { LoanService } from "@/services/LoanService";
import { calculateLoanOffer } from "@/types/financing";
import { answerOrder, nextQuarterOf, orderGaps, orderOutlook, supplierOf, type OrderAnswer } from "@/lib/game/BigOrders";
import { StaffService, type StaffRole } from "@/services/StaffService";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

export type Game = any;
export interface Bot {
  name: string;
  /** Entscheidungen vor der Runde; darf `g` verändern. */
  play: (g: Game, turn: number) => void | Promise<void>;
}

interface Housing { id: string; name: string; type: "gamer" | "office"; quality: number; design: number; price: number }
const CASE: Housing = { id: "bot", name: "Bot Case", type: "gamer", quality: 60, design: 60, price: 60 };
/** Das solideste Gehäuse, das es gerade gibt. */
const solidCase = (g: Game): Housing => {
  const best = COMPUTER_CASE_DEFS.filter(c => isCaseAvailable(c, g.year, g.quarter)).reduce((a, b) => b.quality > a.quality ? b : a);
  return { ...best, name: best.id };
};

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
  return partsShelf(g)
    .filter(c => c.type === type && c.available && c.cost <= maxCost)
    .sort((a, b) => b.performance - a.performance);
}

/** Startet eine Entwicklung wie die Werkbank — nur, wenn das Geld reicht. */
export function design(g: Game, parts: (HardwareComponent | undefined)[], price: number | ((unitCost: number) => number), family: string | null = null, housing = CASE): boolean {
  const components = parts.filter((p): p is HardwareComponent => !!p);
  const unitCost = draftUnitCost(components, housing.price, g.year, g.quarter);
  const model = buildModel({
    name: `Bot ${g.models.length + 1}`, components, case: housing, year: g.year, quarter: g.quarter,
    ...(family && { successor: { family, models: g.models } }),
    price: typeof price === "function" ? Math.round(price(unitCost)) : price,
  });
  if (model.developmentCost > g.company.cash) return false;
  g.models = [...g.models, model];
  g.company = { ...g.company, cash: g.company.cash - model.developmentCost };
  return true;
}

/** Welche Familie ein neues Gerät fortsetzt: nach dem Rat des Spiels, immer dieselbe oder jedes Mal ein Neuanfang. */
export const FAMILY_CHOICES = {
  advice: (g: Game) => adviseFamily(familyOutlook(g.models, g.owners, usualBuyers(g.year, g.quarter), g.year, g.quarter)),
  same: (g: Game) => g.models.length > 0 ? familyOf(g.models[0]) : null,
  fresh: () => null,
} satisfies Record<string, (g: Game) => string | null>;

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
  const now = g.year * 4 + g.quarter, due = g.bigOrders?.due;
  // Womit ein Großauftrag geliefert wird, bleibt bis dahin im Programm.
  const promised = due && supplierOf(g.models.filter((m: any) => m.status === "released"), due);
  for (const m of g.models) {
    if (m !== promised && m.status === "released" && now - (m.releaseYear * 4 + m.releaseQuarter) > quarters) Object.assign(g, discontinue(g, m.id));
  }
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

/**
 * Geräte sind vor dem Verkauf zu bezahlen. Wird das Geld dafür knapp, nimmt eine
 * vernünftige Firma rechtzeitig einen Bankkredit zu den Bedingungen des Spiels auf.
 */
export function borrowForProduction(g: Game): void {
  const revenues: number[] = g.revenueHistory ?? [];
  if (g.company.cash >= (revenues.at(-1) ?? 0)) return;
  const offer = calculateLoanOffer(g.company.reputation, g.year, revenues, LoanService.outstandingDebt(g.loans));
  if (!offer.eligible) return;
  const principal = Math.round(Math.min(offer.maxPrincipal, offer.avgQuarterlyRevenue));
  g.loans = [...g.loans, LoanService.create({ principal, annualRate: offer.annualRate, quartersTotal: 12, year: g.year, quarter: g.quarter })];
  g.company = { ...g.company, cash: g.company.cash + principal };
}

/** Baut eigene Montagelinien, wenn sie sich bald bezahlt machen und die Kasse sie trägt. */
export function buildLines(g: Game): void {
  // Betriebskredit: einmal vereinbart, springt er ein, wenn das Geld für die Produktion fehlt.
  g.operatingCredit = true;
  const newest = g.models.filter((m: any) => m.status === "released").at(-1);
  if (!newest || capacityOf(g).building.length > 0 || g.company.cash < lineCost(g.year) * 5) return;
  const material = draftMaterial(newest, g);
  const payback = linePayback(capacityOf(g), g.unitHistory ?? [], material, g.year);
  if (payback !== null && payback <= 10) Object.assign(g, orderLine(g));
}
/** Ein neues Gerät verkauft sich etwa doppelt so gut wie das alte im besten Quartal des letzten Jahres. */
export function bookForLaunch(g: Game): void {
  Object.assign(g, withBooking(g, 2 * Math.max(0, ...(g.unitHistory ?? []).slice(-4)) - lineUnits(capacityOf(g))));
}
const draftMaterial = (m: any, g: Game) => EconomyModel.calculateBOMCostsWithDecay(m, g.year, g.quarter);

export interface RunResult {
  game: Game;
  end: GameEndCondition;
  turns: number;
  bankrupt: boolean;
  minCash: number;
  lowestFirstYearCash: number;
  quarters: any[];
}

export async function playGame(bot: Bot, difficulty: DifficultyId, seedSalt?: string): Promise<RunResult> {
  let g = newGame(difficulty, seedSalt);
  let minCash = g.company.cash;
  let lowestFirstYearCash = minCash;
  const quarters: any[] = [];
  for (let turn = 0; turn < 60; turn++) {
    HardwareManager.setCustomChips(knownChips(g));
    await bot.play(g, turn);
    const r = await GameMechanics.processQuarterTurn(g, []);
    quarters.push({ year: g.year, quarter: g.quarter, ...r.quarterResults });
    g = {
      ...r.updatedGameState,
      quarter: g.quarter === 4 ? 1 : g.quarter + 1,
      year: g.quarter === 4 ? g.year + 1 : g.year,
      totalRevenue: g.totalRevenue + (r.quarterResults?.totalRevenue ?? 0),
    };
    HardwareManager.setCustomChips(knownChips(g));
    // Wie im Spiel: Geräte mit Preisziel bekommen ihren neuen Preis (AdvanceGame.ts).
    g = followGoals(g);
    minCash = Math.min(minCash, g.company.cash);
    if (turn < 4) lowestFirstYearCash = minCash;
    if (r.gameEndCondition?.isGameEnded) {
      return { game: g, end: r.gameEndCondition, turns: turn + 1, bankrupt: !!r.quarterResults?.bankruptcy, minCash, lowestFirstYearCash, quarters };
    }
  }
  throw new Error("Partie endet nicht");
}

const ALL: StaffRole[] = ["engineer", "marketer", "support", "researcher"];
const best = (g: Game, t: HardwareComponent["type"], max?: number) => available(g, t, max)[0];

/** Teilepreis dieses Quartals, wie ihn die Preisempfehlung im Spiel berücksichtigt. */
const partsIndex = (g: Game) => averageIndex(g.supply, partsOf(g).index, (g.unitHistory ?? []).at(-1) ?? 0);
const partsOf = (g: Game) => partsMarket(DIFFICULTY_PROFILES[g.difficulty as DifficultyId], g.year, g.quarter, g.seedSalt);

/** Schließt einen Liefervertrag, wenn das Spiel dazu rät. */
export function signSupply(g: Game): void {
  const units = recommendContract(g.unitHistory ?? [], partsOf(g));
  if (canSign(g.supply) && contractAdvice(partsOf(g)) && units > 0) g.supplyPlan = units;
}

/**
 * Beantwortet die Anfrage eines Großkunden wie jemand, der das Blatt dazu liest: Was bleibt übrig,
 * was fehlt dafür am Markt, und lohnt sich ein eigenes, sparsames Gerät dafür?
 */
export async function weighOrder(g: Game): Promise<void> {
  // Ein Gerät nur für den Auftrag nimmt den eigenen am Markt Käufer weg: Nach der Lieferung ist Schluss.
  for (const m of g.models) if (m.onlyFor && !g.bigOrders?.due && m.status === "released") Object.assign(g, discontinue(g, m.id));
  const offer = g.bigOrders?.offer;
  if (!offer) return;
  const next = nextQuarterOf((await GameMechanics.processQuarterTurn(answerOrder(g, undefined), undefined, { luck: () => 1 })).quarterResults);
  const look = () => orderOutlook(g, offer, next);
  const usual = Math.max(0, g.company.quarterlyRevenue ?? 0) * 0.35 / Math.max(1, g.unitHistory?.at(-1) ?? 1);
  const worth = (gain: number | null, l: ReturnType<typeof look>) => gain === null ? -Infinity : gain - l.crowded * usual - l.short * offer.price * 2;
  const now = look(), today = worth(now.gain, now);
  const drafts = [40, 60, 90, 130, 180, 250, 350, 500].map(cap => [...allround(g, cap), offer.display ? best(g, "display", Math.max(cap, 120)) : undefined].filter((c): c is HardwareComponent => !!c));
  const housing = offer.sturdy ? solidCase(g) : CASE;
  const fits = drafts.filter(d => orderGaps({ ...draftSpec(d), case: housing } as any, offer).length === 0)
    .map(d => ({ d, cost: draftUnitCost(d, housing.price, g.year, g.quarter) })).sort((a, b) => a.cost - b.cost)[0];
  if (fits) {
    const before = { models: g.models, company: g.company };
    if (design(g, fits.d, c => c * 5, null, housing)) {
      const model = g.models.at(-1);
      // Vorn einsortiert: Der Takt der eigenen Neuheiten richtet sich nach dem letzten Gerät.
      g.models = [{ ...model, onlyFor: true }, ...before.models];
      const then = look();
      if (worth(then.gain, then) - model.developmentCost * 1.2 <= Math.max(0, today)) Object.assign(g, before);
    }
  }
  const l = look(), sure = worth(l.gain, l), more = l.chance * worth(l.gainMore, l);
  Object.assign(g, answerOrder(g, Math.max(sure, more) <= 0 ? "decline" : more > sure ? "more" : "accept"));
}
/** Beantwortet ein Abkommen nach der Schätzung auf dem Blatt: das, was am meisten bringt. */
export function weighPact(g: Game): void {
  const offer = g.pacts?.offer;
  if (!offer) return;
  const o = pactOutlook(g, offer);
  const worth: Record<PactAnswer, number> = { accept: o.accept, more: o.chance * o.more, buy: offer.kind === "chip" && offer.price * 3 > g.company.cash ? -Infinity : o.buy, decline: o.decline };
  Object.assign(g, answerPact(g, PACT_ANSWERS[offer.kind].reduce((a, b) => worth[b] > worth[a] ? b : a)));
}
const alwaysPact = (answer: PactAnswer) => (g: Game): void => { Object.assign(g, answerPact(g, answer)); };
const always = (answer: OrderAnswer) => (g: Game): void => { Object.assign(g, answerOrder(g, answer)); };

/** Setzt den Preis aller Geräte jedes Quartal neu. */
const reprice = (g: Game, price: (guide: { breakEven: number; recommended: number }) => number, jumps = false): void => {
  for (const m of g.models) {
    if (m.status === "discontinued") continue;
    const wanted = price(priceGuide(m, g.year, g.quarter, partsIndex(g)));
    // Sprünge nach oben kosten Ruf; nur der sprunghafte Spieler nimmt das in Kauf.
    const highest = jumps || !m.lastQuarterPrice ? Infinity : m.lastQuarterPrice * (1 + PRICE_HIKE_TOLERANCE);
    g.models = withPrice(g.models, m.id, Math.max(1, Math.floor(Math.min(wanted, highest))));
  }
};

interface Plan {
  /** Höchstkosten je Bauteil. */
  cap: (g: Game) => number;
  /** Alle wie viele Quartale ein neues Gerät kommt (bei Verlust früher). */
  every: number;
  parts?: (g: Game, cap: number) => (HardwareComponent | undefined)[];
  /** Preisziel; ohne Angabe Gewinn. Gilt nicht, wenn `price` den Preis von Hand setzt. */
  goal?: PriceGoal | ((g: Game) => PriceGoal);
  housing?: (g: Game) => Housing;
  price?: (guide: { breakEven: number; recommended: number }, turn: number) => number;
  /** Erhöht Preise auch sprunghaft. */
  jumps?: boolean;
  /** Ohne Angabe der Rat des Spiels. */
  family?: keyof typeof FAMILY_CHOICES;
  /** Antwort auf Großaufträge; ohne Angabe wird jeder durchgerechnet. */
  orders?: (g: Game) => void | Promise<void>;
  /** Antwort auf Abkommen; ohne Angabe wird jedes durchgerechnet. */
  pacts?: (g: Game) => void;
  /** Letztes Wort nach allen anderen Entscheidungen. */
  finally?: (g: Game) => void | Promise<void>;
}

/** Mehr kostet kein Diskettenlaufwerk. */
const FLOPPY_COST = 200;
const allround = (g: Game, cap: number, storageCap = cap) =>
  [best(g, "cpu", cap), best(g, "gpu", cap), best(g, "memory", cap), best(g, "sound", cap), best(g, "storage", storageCap)];

/**
 * Vergleicht Entwürfe wie in der Werkbank: Interesse der Zielgruppen mal Gewinn je
 * Gerät beim empfohlenen Preis. Kennt die Konkurrenz nicht.
 */
const bestFor = (segments: MarketSegment[]) => (g: Game): (HardwareComponent | undefined)[] => {
  const value = (parts: HardwareComponent[]) => {
    const m = { ...draftSpec(parts), case: CASE, releaseYear: g.year, releaseQuarter: g.quarter, price: 0 } as any;
    const { breakEven, recommended: price } = priceGuide(m, g.year, g.quarter);
    return (price - breakEven) * segments.reduce(
      (s, seg) => s + baseBuyers(seg, g.year, g.quarter) * soloInterest({ ...m, price }, seg, g.year, g.quarter), 0);
  };
  const drafts = [60, 100, 160, 250, 400, 700].flatMap(cap => [false, true].flatMap(display => [cap, Math.min(cap, FLOPPY_COST)].map(storageCap =>
    [...allround(g, cap, storageCap), display ? best(g, "display", cap) : undefined].filter((c): c is HardwareComponent => !!c))));
  // Gleiche Entwürfe nur einmal bewerten.
  const distinct = [...new Map(drafts.map(d => [d.map(c => c.name).join("|"), d])).values()];
  return distinct.map(d => ({ d, value: value(d) })).sort((a, b) => b.value - a.value)[0].d;
};

/** Führt eine Firma nach Plan: Team, regelmäßig neue Geräte, empfohlene Budgets. */
const firm = ({ cap, every, parts = allround, price, goal = "profit", housing = () => CASE, jumps, family = "advice", orders = weighOrder, pacts = weighPact, finally: last }: Plan): Bot["play"] => async (g, turn) => {
  // Das Team wächst erst, wenn die Kasse es trägt.
  staffUp(g, ALL, g.company.cash > 1_000_000 ? 2 : 1);
  // Reicht das Geld nicht, wird im nächsten Quartal wieder gefragt.
  const newest = g.models.at(-1);
  const age = newest ? g.year * 4 + g.quarter - (newest.releaseYear * 4 + newest.releaseQuarter) : Infinity;
  // Schreibt die Firma Verluste, wartet niemand Vernünftiges auf den Kalender.
  if (age >= every || (age >= 4 && (g.profitHistory?.at(-1) ?? 0) < 0)) design(g, parts(g, cap(g)), c => c * 2, FAMILY_CHOICES[family](g), housing(g));
  if (g.models.at(-1)?.status === "released") retireOld(g, every);
  if (price) reprice(g, guide => price(guide, turn), jumps);
  else {
    const priceGoal = typeof goal === "function" ? goal(g) : goal;
    Object.assign(g, followGoals({ ...g, models: g.models.map((m: any) => m.onlyFor ? m : { ...m, priceGoal }) }));
  }
  borrowForProduction(g);
  buildLines(g);
  signSupply(g);
  // Kommt nächstes Quartal ein neues Gerät, sind heute mehr Plätze zu reservieren.
  if (age === every - 1) bookForLaunch(g);
  g.budget = recommended(g);
  await orders(g);
  pacts(g);
  return last?.(g);
};

const rising = (start: number, perYear: number) => (g: Game) => start + (g.year - 1983) * perYear;
/** Höchstpreis für Laufwerk und Monitor: Das erste Gerät muss die kleine Kasse noch tragen. */
const extras = (g: Game) => g.models.length === 0 ? 200 : 450;
/** Ab 1987 zählt auch für Konstruktion und Büro, was auf dem Schirm zu sehen ist: Wer dann Technik verkauft, liefert einen Monitor mit. */
const withMonitor = (g: Game, cap: number) => [...allround(g, cap, Math.min(cap, extras(g))), g.year >= 1987 ? best(g, "display", cap) : undefined];
/** Mittelklasse muss technisch mitwachsen: Wer sein Teilebudget kaum erhöht, fällt zurück. */
const MID_RANGE: Plan = { cap: rising(80, 60), every: 4, parts: withMonitor };

/** Baut die teuersten Geräte. */
const TOP: Plan = { cap: () => Infinity, every: 4, parts: withMonitor };

/** Baut jedes Gerät mit dem Schnellbau der Werkbank. */
export const quickBuilder = (kind: PresetKind): Bot => ({
  name: `Schnellbau: ${kind}`,
  play: firm({ ...TOP, parts: g => quickBuild(kind, partsShelf(g),
    [{ ...CASE, available: true }], { cash: g.company.cash, year: g.year, quarter: g.quarter }).parts }),
});

const starter = (g: Game) => [best(g, "cpu"), best(g, "gpu"), best(g, "memory"), best(g, "sound"), best(g, "storage")];

/** Bestellt und reserviert dieses Vielfache des erwarteten Absatzes, ohne aufs Lager zu schauen; wer zu viel baut, reserviert auch alle Plätze. */
const produceTimes = (factor: number) => async (g: Game): Promise<void> => {
  const { modelResults, capacity } = (await GameMechanics.processQuarterTurn(g)).quarterResults;
  for (const r of modelResults) g.models = withProduction(g.models, r.modelId, Math.round((r.recommended + r.stockBefore) * factor));
  Object.assign(g, withBooking(g, factor > 1 ? Infinity : capacity.recommended * factor));
};

/** Verkauft Anteile, wenn das Geld für die nächste Fertigung fehlt: je Quartal ein Investor. */
function sellSharesInNeed(g: Game): void {
  const [investor] = openInvestors(g.vcRounds);
  if (investor && g.models.length > 1 && g.company.cash < (g.revenueHistory?.at(-1) ?? 0) / 2 + 100_000) Object.assign(g, invest(g, investor, 20));
}

/** Nimmt jeden Kredit, den die Bank gibt, und steckt alles in Fertigung, Verträge und Werbung. */
function spendCredit(g: Game): void {
  const offer = calculateLoanOffer(g.company.reputation, g.year, g.revenueHistory ?? [], LoanService.outstandingDebt(g.loans));
  if (offer.eligible) {
    g.loans = [...g.loans, LoanService.create({ principal: offer.maxPrincipal, annualRate: offer.annualRate, quartersTotal: 12, year: g.year, quarter: g.quarter })];
    g.company = { ...g.company, cash: g.company.cash + offer.maxPrincipal };
  }
  if (capacityOf(g).building.length === 0) Object.assign(g, orderLine(g));
  Object.assign(g, withBooking(g, Infinity));
  if (canSign(g.supply) && (g.unitHistory ?? []).some((u: number) => u > 0)) g.supplyPlan = contractLimit(g.unitHistory);
  g.budget = { ...g.budget, marketing: g.budget.marketing * 2, research: g.budget.research * 2 };
}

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
    // Sonst dieselbe Firma wie die Mittelklasse.
    name: "Preis springt jedes Quartal hin und her",
    play: firm({ ...MID_RANGE, jumps: true, price: (r, turn) => turn % 2 ? r.recommended * 1.6 : Math.max(r.breakEven * 1.02, r.recommended * 0.6) }),
  },
  // Dieselbe Firma wie der stärkste vernünftige Plan, nur mit schlechtem Betrieb.
  { name: "Baut immer viel zu viel", play: firm({ ...TOP, finally: produceTimes(2) }) },
  { name: "Baut immer zu wenig", play: firm({ ...TOP, finally: produceTimes(0.5) }) },
  { name: "Alles auf Kredit", play: firm({ ...TOP, finally: spendCredit }) },
  { name: "Preisdrücker: immer knapp über den Kosten", play: firm({ ...MID_RANGE, price: r => r.breakEven * 1.03 }) },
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

export const TECH_LEADER: Bot = { name: "Technikführer: beste Teile, jährlich neu", play: firm(TOP) };


/** Spielt nach Muster: immer die besten Teile und die Empfehlung, Anfragen bleiben liegen. */
export const PATTERN: Bot = { name: "Muster: beste Teile, lehnt alles ab", play: firm({ ...TOP, orders: () => {}, pacts: () => {} }) };
/** Nimmt jeden Großauftrag und jedes Abkommen ungeprüft an. */
export const YES_TO_ALL: Bot = { name: "Sagt zu allem ja", play: firm({ ...TOP, orders: always("accept"), pacts: alwaysPact("accept") }) };

/** Wägt Großaufträge ab, nimmt oder lehnt Abkommen aber immer gleich. */
export const withPacts = (answer: PactAnswer): Bot => ({ name: `Abkommen immer: ${answer}`, play: firm({ ...TOP, pacts: alwaysPact(answer) }) });

/** Firmen bezahlen Rechenleistung, Speicher und einen guten Monitor. */
export const OFFICE: Bot = {
  name: "Büro: beste Teile mit Monitor, jährlich neu",
  play: firm({ ...TOP, parts: (g, cap) => [...allround(g, cap, Math.min(cap, extras(g))), best(g, "display", Math.min(cap, extras(g)))] }),
};

/** Starke Technik im besten Gehäuse; teuer verkauft, sobald es ein wirklich gutes gibt. */
export const PREMIUM: Bot = {
  name: "Premium: beste Teile im besten Gehäuse",
  play: firm({ ...TOP, housing: solidCase, goal: g => solidCase(g).quality > 70 ? "premium" : "profit" }),
};

/** Der Technikführer mit anderer Familienplanung. */
export const withFamilies = (family: keyof typeof FAMILY_CHOICES): Bot => ({ name: `Technikführer (${family})`, play: firm({ ...TOP, family }) });

/**
 * Eine Firma mit Investoren: Sie verkauft zu Beginn je Quartal einem 10 %, und sobald die Kasse
 * es leicht trägt, kauft sie alles zurück, was über den Mindestanteil für dessen Beitrag hinausgeht.
 */
export const withInvestors = (bot: Bot, investors: InvestorId[]): Bot => ({
  name: `${bot.name} (${investors.join(", ")})`,
  play: (g, turn) => {
    if (investors[turn]) Object.assign(g, invest(g, investors[turn], 10));
    for (const r of shareholders(g.vcRounds)) {
      const points = stakeOf(r) - ACTIVE_STAKE;
      if (points > 0 && buybackCost(g, r, points) * 1.5 < g.company.cash) Object.assign(g, buyBack(g, r.id, points));
    }
    return bot.play(g, turn);
  },
});
export const withInvestor = (investor: InvestorId): Bot => withInvestors(TECH_LEADER, [investor]);

/** Folgt der Schätzung für Großprojekte (`share`: höchster Anteil der Kasse), oder baut mit "all", was die Kasse irgend hergibt. */
export const withProjects = (bot: Bot, share: number | "all"): Bot => ({
  name: `${bot.name} (${share === "all" ? "alle Projekte sofort" : "Projekte nach Schätzung"})`,
  play: async (g, turn) => {
    await bot.play(g, turn);
    const own = playerProjectFirm(g), projects = g.megaProjects ?? {};
    const team = () => g.staff.filter((s: any) => s.role === "researcher").length;
    const ready = (id: MegaProjectId) => canStartProject(projectDef(id), g.year, g.company.cash, team(), projects, own.yearRevenue).ok;
    const id = share === "all" ? MEGA_PROJECTS.find(p => g.year >= p.minYear && projects[p.id]?.status !== "building" && levelOf(projects[p.id]) < MAX_LEVEL)?.id
      : bestProject(projects, own, g.year, g.quarter, g.company.cash * share);
    // Fehlende Forscher:innen einstellen, eine Person je Quartal.
    if (id && team() < projectDef(id).minResearchStaff) staffUp(g, ["researcher"], projectDef(id).minResearchStaff);
    if (id && ready(id)) g.megaProjects = startProject(projects, id, own.yearRevenue);
  },
});

/** Vernünftige, unterschiedliche Strategien. */
export const SENSIBLE_BOTS: Bot[] = [
  { name: "Massenmarkt: Spielgeräte zum kleinen Preis, jährlich neu", play: firm({ cap: () => 0, every: 4, parts: bestFor(["gamer"]), goal: "share" }) },
  { name: "Mittelklasse: solide Teile, jährlich neu", play: firm(MID_RANGE) },
  TECH_LEADER,
  OFFICE,
  PREMIUM,
  { name: "Gemächlich: alle zwei Jahre ein Gerät", play: firm({ cap: rising(120, 25), every: 8, finally: sellSharesInNeed }) },
];
