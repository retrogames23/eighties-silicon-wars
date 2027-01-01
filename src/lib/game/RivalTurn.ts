// ============================================================================
// RivalTurn — Abrechnung und Entscheidungen der Rivalen am Quartalsende.
//
//   0. Zu Beginn: bauen und bezahlen, was im Vorquartal bestellt wurde
//   1. Abrechnen: Umsatz − Herstellung − Lager − Werbung − laufende Kosten = neue Kasse
//   2. Pleite? Dann verschwindet die Firma vom Markt.
//   3. Entscheiden nach Charakter: neues Gerät, Preis, Abverkauf, Menge, Werbung, Sparen
//
// Die Firmen sehen nur, was am Markt sichtbar war, und handeln fürs nächste
// Quartal — der Spieler kann also darauf antworten. Kein Zufall, kein LLM:
// gleicher Spielstand, gleiche Entscheidung. Jede Entscheidung nennt ihren Grund.
// ============================================================================

import type { Competitor, CompetitorModel } from "@/lib/game/types";
import { nextQuarter, quarterIndex, type DifficultyProfile } from "@/lib/game/Difficulty";
import {
  averagePartPerformance, characterOf, chipParts, designRival, inflationAt, MAX_RIVAL_MODELS, MODEL_LIFETIME_Q,
  partsOnSale, releaseCadence, rivalMaterial, toDevice, type RivalCharacter, type RivalDesign,
} from "@/lib/game/CompetitorAI";
import { addProfit } from "@/lib/game/CompanyValue";
import { activePriceWars, computeScaleCosts, PRICE_WAR_CUT, type PriceWar } from "@/lib/game/LateGame";
import {
  MARKET_SEGMENTS, nextAwareness, nextImage, previewSales, type MarketFirm, type MarketInput, type MarketResult, type MarketSegment,
} from "@/lib/game/Market";
import { clearanceValue, planProduction, recommendQuantity, settleStock, stockOf, stockValue, unitCostAt } from "@/lib/game/Production";
import {
  advanceCapacity, affordableUnits, capacityCosts, capacityUnits, LINE, lineCost, linePayback, lineUnits, slotFee, newCapacity, recommendBooking,
} from "@/lib/game/Capacity";
import {
  advanceContract, averageIndex, canSign, contractAdvice, expectedIndex, offerIndex, partsAvailable, recommendContract, shortfallCost, type PartsMarket,
} from "@/lib/game/Supply";
import { creditLimit, creditRate, drawCredit } from "@/lib/game/OperatingCredit";
import { draftDevelopmentCost } from "@/lib/game/ModelFactory";
import { advanceMegaProjects, bestProject, projectBonus, projectFirm, startProject, type MegaProjectId } from "@/lib/game/Projects";
import { advanceOwners, familyOf } from "@/lib/game/Family";
import { EconomyModel } from "@/components/EconomyModel";
import { HardwareManager } from "@/utils/HardwareManager";

export type RivalMoveKind = "price_cut" | "price_hike" | "new_model" | "clearance_sale" | "new_line" | "new_project" | "supply_deal" | "marketing_push" | "layoffs" | "bankrupt";
export type RivalMoveReason =
  | "lost_customers" | "better_profit" | "more_demand" | "old_lineup" | "new_technology" | "new_chip" | "copied" | "fresh_start"
  | "full_stock" | "cheaper_units" | "long_term" | "shortage_ahead" | "cheap_parts" | "unknown_brand" | "losses" | "out_of_money";

export interface RivalMove {
  kind: RivalMoveKind;
  reason: RivalMoveReason;
  /** Begonnenes Großprojekt. */
  project?: MegaProjectId;
  /** Betroffenes Gerät, alter und neuer Preis. */
  model?: string;
  from?: number;
  to?: number;
  /** Firma, an die Kunden gingen oder deren Gerät nachgebaut wurde (ID, "player" = Spieler). */
  other?: string;
  year: number;
  quarter: number;
}

export interface RivalBooks {
  units: number;
  revenue: number;
  /** Herstellung, Versand und nicht abgenommene Teile. */
  production: number;
  storage: number;
  /** Reservierte Plätze und eigene Montage. */
  capacity: number;
  marketing: number;
  overhead: number;
  /** Großprojekte: Raten und Betrieb abzüglich Lizenzen. */
  projects?: number;
  development: number;
  /** Abgaben und einmalige Zahlungen aus Abkommen mit dem Spieler. */
  deals?: number;
  /** Der einmalige Teil davon. */
  dealsOnce?: number;
  /** Erlös für Restbestände eingestellter Geräte. */
  clearance: number;
  /** Veränderung des Lagerwerts: zählt zum Gewinn, aber nicht zur Kasse. */
  stockChange: number;
  profit: number;
}

/** Werbe-Budget, das bei jedem Rivalen halb so stark wirkt wie höchstens möglich (1983er $). */
const RIVAL_AD_HALF_EFFECT = 250_000;
/** So viele Verlustquartale nacheinander lösen Sparmaßnahmen aus. */
const LOSSES_BEFORE_LAYOFFS = 3;
/** Ab so vielen Quartalen laufender Kosten in der Kasse gilt eine Firma als reich. */
const RICH_QUARTERS = 60;
/** Kredit, den eine Firma höchstens bekommt: Vielfaches ihrer laufenden Kosten. */
const CREDIT_LINE_QUARTERS = 3;
/** Reserve auf die erwarteten Verkäufe: Ausverkauft zu sein ist teurer als ein kleiner Rest. */
const PRODUCTION_RESERVE = 1.05;
/** Ab diesem Vielfachen der erwarteten Verkäufe gilt ein Lager als zu voll. */
const FULL_STOCK = 1.25;
const CLEARANCE_DISCOUNTS = [0.1, 0.2, 0.3];
/** So lange drängt ein fremder Chip auf ein neues Gerät (Quartale). */
const CHIP_FRESH = 8;
/** Eine eigene Linie baut, wer sie so schnell wieder verdient und so oft bezahlen könnte. */
const LINE_PAYBACK_QUARTERS = 10;
const LINE_CASH_MULTIPLE = 5;

export interface RivalTurnInput {
  rivals: Competitor[];
  /** Alle Firmen, wie sie in diesem Quartal am Markt standen (Spieler zuerst). */
  firms: MarketFirm[];
  market: MarketResult;
  profile: DifficultyProfile;
  year: number;
  quarter: number;
  /** Teilemarkt: derselbe Tagespreis wie beim Spieler. */
  parts: PartsMarket;
  /** Konjunktur dieses Quartals. Die Rivalen nehmen an, dass sie so bleibt. */
  demand: MarketInput["demand"];
  priceWars: PriceWar[];
  priceWarDampen: number;
  /** Verkäufe je Firma, neuestes Quartal zuletzt (für die Garantiekosten). */
  unitHistory: Record<string, number[]>;
}

const segmentUnitsOf = (market: MarketResult, id: string): Record<MarketSegment, number> => {
  const out = { gamer: 0, business: 0, workstation: 0 };
  for (const d of Object.values(market.units[id] ?? {})) for (const s of MARKET_SEGMENTS) out[s] += d[s];
  return out;
};

const total = (u: Record<MarketSegment, number>) => u.gamer + u.business + u.workstation;

/** Bekanntheit nach der Werbung dieses Quartals — dieselbe Regel wie beim Spieler. */
export function rivalsAfterAds(rivals: Competitor[], buyers: number, unitHistory: Record<string, number[]>, year: number): Competitor[] {
  return rivals.map(r => r.status === "bankrupt" ? r : {
    ...r,
    awareness: nextAwareness({
      points: (r.awareness ?? 0) * 100,
      marketing: r.marketingBudget,
      halfEffectBudget: RIVAL_AD_HALF_EFFECT * inflationAt(year),
      buyersShare: (unitHistory[r.id]?.at(-1) ?? 0) / buyers,
    }) / 100,
  });
}

const creditLine = (c: RivalCharacter, year: number) => CREDIT_LINE_QUARTERS * c.overhead * inflationAt(year);

/**
 * Quartalsbeginn: Jede Firma baut, was sie bestellt hat und bezahlen kann. Ohne
 * Bestellung (Spielbeginn, ältere Spielstände) gilt die erwartete Nachfrage.
 */
export function rivalsAfterProduction(
  rivals: Competitor[], expected: MarketResult, year: number, quarter: number,
  parts: PartsMarket, unitHistory: Record<string, number[]> = {},
): Competitor[] {
  return rivals.map(r => {
    if (r.status === "bankrupt") return r;
    const orders = r.models.map(m => {
      const wanted = expected.units[r.id]?.[m.name];
      return {
        id: m.name, material: rivalMaterial(m.spec!, year, quarter) * projectBonus(r.projects).parts,
        wanted: m.productionPlan ?? recommendQuantity(wanted ? total(wanted) : 0, stockOf(m)),
      };
    });
    // Betriebskredit wie beim Spieler; vor dem ersten Umsatz zählt der Kreditrahmen der Firma.
    const credit = r.revenueHistory
      ? creditLimit({ revenues: r.revenueHistory, stock: stockValue(r.models) }) : creditLine(characterOf(r.id)!, year);
    const budget = (r.cash ?? 0) + credit;
    // Wer noch keine Kapazität im Spielstand hat, steigt mit genug Plätzen für das ein, was er bezahlen kann.
    const wanted = orders.reduce((s, o) => s + o.wanted, 0);
    const material = orders.reduce((s, o) => s + o.wanted * o.material, 0) / Math.max(1, wanted);
    const capacity = r.capacity ?? newCapacity(Math.min(wanted * 1.5, affordableUnits(Math.max(0, budget), material * parts.index)));
    const plan = planProduction(orders, budget, { units: capacityUnits(capacity), lineUnits: lineUnits(capacity) }, {
      units: partsAvailable(r.supply, parts, unitHistory[r.id] ?? []), indexAt: units => averageIndex(r.supply, parts.index, units),
    });
    return { ...r, capacity, models: r.models.map(m => ({ ...m, produced: plan.units.get(m.name)! })) };
  });
}

/** Schließt das Quartal für alle Rivalen ab und trifft ihre Entscheidungen fürs nächste. */
export function runRivalTurn(input: RivalTurnInput): Competitor[] {
  const settled = input.rivals.map(r => r.status === "bankrupt" ? { ...r, moves: [] } : settle(r, input));
  const survivors = new Set(settled.filter(r => r.status !== "bankrupt").map(r => r.id));
  const firms = input.firms.filter(f => f.id === "player" || survivors.has(f.id));
  // Alle entscheiden gleichzeitig: Keine Firma kennt die Pläne der anderen.
  return settled
    .map(r => survivors.has(r.id) ? decide(r, { ...input, firms }) : r)
    .map(r => r.status === "bankrupt" ? r : { ...r, profitHistory: addProfit(r.profitHistory, r.books!.profit - (r.books!.dealsOnce ?? 0)) });
}

// ---------------------------------------------------------------------------
// Abrechnung
// ---------------------------------------------------------------------------

export const overheadOf = (c: RivalCharacter, r: Competitor, year: number, revenue: number) =>
  (c.overhead * inflationAt(year) + revenue * EconomyModel.ADMIN_SHARE) * (r.overheadFactor ?? 1);

function settle(r: Competitor, input: RivalTurnInput): Competitor {
  const { year, quarter, market, parts } = input;
  const c = characterOf(r.id)!;
  let revenue = 0, production = 0, storage = 0;
  const capacity = r.capacity!;
  const built = r.models.reduce((s, m) => s + (m.produced ?? 0), 0);
  const contractShare = built > 0 ? Math.max(0, 1 - lineUnits(capacity) / built) : 1;
  const projects = advanceMegaProjects(r.projects ?? {}, projectFirm(r.revenueHistory, 0).yearRevenue);
  const projectCosts = projects.effects.buildCost + projects.effects.upkeep - projects.effects.licenseIncome;
  const partsIndex = averageIndex(r.supply, parts.index, built) * projects.effects.bomMultiplier;
  let prepaid = 0;
  const models = r.models.map(m => {
    const sold = market.units[r.id]?.[m.name];
    const unitsSold = sold ? total(sold) : 0;
    const cost = unitCostAt(rivalMaterial(m.spec!, year, quarter) * partsIndex, contractShare);
    const { produced = 0, productionPlan: _, ...rest } = m;
    const settled = settleStock({ stock: stockOf(m), stockCost: m.stockCost ?? 0, produced, cost, sold: unitsSold });
    revenue += unitsSold * m.price;
    prepaid += produced * cost;
    production += produced * cost + unitsSold * EconomyModel.shippingCost(year);
    storage += settled.storage;
    return { ...rest, unitsSold, stock: settled.left, stockCost: settled.stockCost, soldOut: settled.left === 0 };
  });
  production += shortfallCost(r.supply, built);
  // Ein Großauftrag, den der Spieler nicht bekam: gebaut vom Auftragsfertiger.
  const order = r.bigOrder;
  if (order) {
    revenue += order.units * order.price;
    // Die Verwaltung zählt unten mit dem Umsatz.
    production += order.units * (order.cost * (1 - EconomyModel.ADMIN_SHARE) + slotFee(year));
  }
  const stockChange = stockValue(models) - stockValue(r.models);
  const units = models.reduce((s, m) => s + m.unitsSold, 0);
  const base = overheadOf(c, r, year, revenue);
  const scale = computeScaleCosts({
    year, unitHistory: input.unitHistory[r.id] ?? [units], supportBudget: base * 0.15,
    employees: 1, activeModels: models.length, periodCostBase: base,
  });
  const interest = Math.max(0, -(r.cash ?? 0)) * 0.05
    + drawCredit(prepaid, r.cash ?? 0, creditRate(year, r.reputation)).interest;
  const capacityCost = capacityCosts(capacity, year).total;
  const overhead = base + scale.warrantyCost + scale.bureaucracyCost + scale.portfolioComplexityCost + interest;
  const cashFlow = revenue - production - storage - capacityCost - r.marketingBudget - overhead - projectCosts + (r.deals ?? 0);
  const profit = cashFlow + stockChange;
  const cash = Math.round((r.cash ?? 0) + cashFlow);
  const books: RivalBooks = {
    units, revenue: Math.round(revenue), production: Math.round(production), storage: Math.round(storage), capacity: capacityCost, marketing: r.marketingBudget,
    overhead: Math.round(overhead), projects: projectCosts, deals: r.deals ?? 0, dealsOnce: r.dealsOnce ?? 0, development: 0, clearance: 0, stockChange, profit: Math.round(profit),
  };
  const next = {
    ...r, models, cash, books, projects: projects.next, bigOrder: undefined, deals: undefined, dealsOnce: undefined,
    revenueHistory: [...(r.revenueHistory ?? []), books.revenue].slice(-4),
    // Die Reservierung vom letzten Quartal gilt jetzt.
    capacity: advanceCapacity(capacity, r.capacityPlan ?? capacity.contract),
    capacityPlan: undefined,
    owners: advanceOwners(r.owners, r.models.map(m => ({
      family: familyOf({ id: m.name, family: m.family }), units: market.units[r.id]?.[m.name] ?? { gamer: 0, business: 0, workstation: 0 },
    }))),
    lossQuarters: profit < 0 ? (r.lossQuarters ?? 0) + 1 : 0,
    moves: [] as RivalMove[],
  };
  if (cash < -creditLine(c, year)) {
    // Das restliche Lager geht an die Gläubiger.
    const lost = stockValue(models);
    return {
      ...next, books: { ...books, stockChange: stockChange - lost, profit: books.profit - lost }, status: "bankrupt", models: [], marketingBudget: 0, marketShare: 0,
      moves: [{ kind: "bankrupt", reason: "out_of_money", year, quarter }],
    };
  }
  return next;
}

// ---------------------------------------------------------------------------
// Entscheidungen
// ---------------------------------------------------------------------------

/** Wem die Firma in ihrer Hauptzielgruppe Kunden überlassen musste. */
function lostCustomers(r: Competitor, input: RivalTurnInput): { lost: boolean; to?: string } {
  // Ausverkauft: Die Kunden wollten kaufen, der Preis war nicht schuld.
  if (r.models[0]?.soldOut) return { lost: false };
  const seg = r.segment!;
  const shareNow = (id: string) => segmentUnitsOf(input.market, id)[seg] / Math.max(1, input.market.buyers[seg]);
  const before = r.segmentShares;
  if (!before || before[r.id] === undefined) return { lost: false };
  if (shareNow(r.id) >= before[r.id] * 0.9) return { lost: false };
  const gains = input.firms.filter(f => f.id !== r.id)
    .map(f => ({ id: f.id, gain: shareNow(f.id) - (before[f.id] ?? 0) }))
    .sort((a, b) => b.gain - a.gain);
  return { lost: true, to: gains[0]?.gain > 0 ? gains[0].id : undefined };
}

/** Welche Entwürfe und Preise (Vielfache des üblichen) eine Firma vergleicht. */
const PLANNING: Record<DifficultyProfile["rivalPlanning"], {
  ambition: (c: RivalCharacter) => number[]; displays: (c: RivalCharacter) => boolean[]; prices: number[];
}> = {
  careful: { ambition: c => c.ambition, displays: c => [c.withDisplay], prices: [0.85, 1, 1.25] },
  thorough: {
    ambition: c => c.ambition, displays: c => [c.withDisplay],
    prices: [0.85, 1, 1.2, 1.45],
  },
};

function decide(r: Competitor, input: RivalTurnInput): Competitor {
  const { profile, year, quarter } = input;
  const plan = PLANNING[profile.rivalPlanning];
  const c = characterOf(r.id)!;
  const at = nextQuarter(year, quarter);
  const now = quarterIndex(year, quarter);
  const infl = inflationAt(at.year);
  const moves: RivalMove[] = [];
  const say = (m: Omit<RivalMove, "year" | "quarter">) => moves.push({ ...m, year, quarter });
  const loss = lostCustomers(r, input);

  // --- Bauteile: Liefervertrag, wenn er günstig ist oder ein Engpass droht ---
  const recentUnits = input.unitHistory[r.id] ?? [];
  const contractUnits = recommendContract(recentUnits, input.parts);
  const advice = contractAdvice(input.parts);
  const signs = canSign(r.supply) && advice !== null && contractUnits > 0;
  if (signs) say({ kind: "supply_deal", reason: advice });
  const supply = advanceContract(r.supply, !signs ? null : {
    units: contractUnits, index: offerIndex(input.parts),
    material: Math.round(rivalMaterial(r.models[0].spec!, year, quarter)),
  });
  /** Womit die Firma nächstes Quartal für Teile rechnet. */
  const partsIndex = averageIndex(supply, expectedIndex(input.parts), recentUnits.at(-1) ?? 0) * projectBonus(r.projects).parts;
  const cost = (spec: CompetitorModel["spec"]) =>
    EconomyModel.costPerSale(rivalMaterial(spec!, at.year, at.quarter) * partsIndex, at.year);

  /** Preis, ab dem ein Verkauf auch Vertrieb und Verwaltung deckt. */
  const breakEven = (spec: CompetitorModel["spec"]) => cost(spec) / (1 - EconomyModel.ADMIN_SHARE);

  const sales = previewSales({ ...at, firms: input.firms, demand: input.demand }, r.id);
  const expectedSales = (models: CompetitorModel[]) => sales(models.map(m => ({ id: m.name, device: toDevice(m) })));
  /** Was die Firma mit diesem Angebot verdienen würde, wenn alle anderen stillhalten. */
  const outlook = (models: CompetitorModel[]): number => {
    const units = expectedSales(models);
    return models.reduce((s, m) => s + units[m.name] * (m.listPrice! * (1 - EconomyModel.ADMIN_SHARE + c.hungerForShare) - cost(m.spec)), 0);
  };

  let cash = r.cash!;
  let generation = r.generation ?? 1000;
  let books = r.books!;
  let overheadFactor = r.overheadFactor ?? 1;
  let reputation = r.reputation;

  // Ladenhüter und Überalterte aus dem Programm, aber nie das letzte Gerät.
  let models: CompetitorModel[] = r.models
    .map(m => ({ ...m, price: m.listPrice ?? m.price, listPrice: m.listPrice ?? m.price }))
    .filter((m, i) => i === 0 || (now - quarterIndex(m.releaseYear, m.releaseQuarter) < MODEL_LIFETIME_Q
      && m.unitsSold >= books.units * 0.03));

  // --- Neues Gerät ---------------------------------------------------------
  const newest = models[0];
  const age = now + 1 - quarterIndex(newest.releaseYear, newest.releaseQuarter);
  // Volle Kassen beschleunigen die Entwicklung (außer auf der leichten Stufe).
  const rich = profile.rivalsFightBack && cash > c.overhead * infl * RICH_QUARTERS;
  const cadence = Math.max(2, Math.round(releaseCadence(c, profile) * (rich ? 0.7 : 1)));
  const freshCpu = partsOnSale(at.year, at.quarter).some(p => p.type === "cpu"
    && !partsOnSale(year, quarter).some(q => q.name === p.name));
  // Ein neuer Chip will genutzt sein: Dafür kommt das nächste Gerät früher.
  const latest = r.chips?.at(-1);
  const carries = (spec: CompetitorModel["spec"]) => !!latest && [spec?.gpu, spec?.sound].includes(HardwareManager.customChipDisplayName(latest));
  const freshChip = !!latest && !carries(newest.spec) && !r.models.some(m => carries(m.spec)) && now - quarterIndex(latest.developedYear, latest.developedQuarter) < CHIP_FRESH;
  const early = age >= Math.ceil(cadence * 0.6) && (freshChip || profile.rivalsFightBack && (loss.lost || freshCpu));
  if (age >= cadence || early) {
    const designs: (RivalDesign & { other?: string })[] =
      plan.ambition(c).flatMap(a => plan.displays(c).map(d => designRival(c, profile, at.year, at.quarter, a, d, r.chips)));
    if (c.copies) {
      const copy = bestSellerToCopy(r, input, at);
      if (copy) designs.push(copy);
    }
    /** Der Nachfolger gehört zur Familie des neuesten Geräts. */
    const family = familyOf({ id: newest.name, family: newest.family });
    const familySince = newest.familySince ?? quarterIndex(newest.releaseYear, newest.releaseQuarter);
    const developmentCost = (d: RivalDesign, successor: boolean) => draftDevelopmentCost(d.components, at.year, successor);
    const options = designs
      .filter(d => developmentCost(d, true) <= cash * c.riskAppetite)
      .flatMap(d => plan.prices.map(p => {
        const price = Math.round(rivalMaterial(d.spec, at.year, at.quarter) * c.markup * p);
        const model: CompetitorModel = {
          name: `${c.series} ${generation + 100}`, price, listPrice: price,
          performance: averagePartPerformance(d.components),
          releaseYear: at.year, releaseQuarter: at.quarter, unitsSold: 0, spec: d.spec, family, familySince,
        };
        return { d, model, value: outlook([model, ...models].slice(0, MAX_RIVAL_MODELS)) };
      }))
      .filter(o => o.model.price > breakEven(o.model.spec))
      .sort((a, b) => b.value - a.value);
    if (options.length > 0) {
      const { d, value, model: successor } = options[0];
      // Neuanfang, wenn die Altlasten der Familie schwerer wiegen als ihre Stammkunden.
      const fresh = { ...successor, family: successor.name, familySince: undefined };
      const starts = developmentCost(d, false) <= cash * c.riskAppetite
        && outlook([fresh, ...models].slice(0, MAX_RIVAL_MODELS)) - developmentCost(d, false) > value - developmentCost(d, true);
      const model = starts ? fresh : successor;
      const development = developmentCost(d, !starts);
      cash -= development;
      books = { ...books, development, profit: books.profit - development };
      generation += 100;
      models = [model, ...models].slice(0, MAX_RIVAL_MODELS);
      reputation += 1;
      say({
        kind: "new_model", model: model.name, to: model.price,
        ...(d.other ? { reason: "copied" as const, other: d.other }
          : freshChip && carries(model.spec) ? { reason: "new_chip" as const }
          : loss.lost ? { reason: "lost_customers" as const, other: loss.to }
          : starts ? { reason: "fresh_start" as const }
          : freshCpu ? { reason: "new_technology" as const } : { reason: "old_lineup" as const }),
      });
    }
  }

  // --- Preise --------------------------------------------------------------
  const atWar = activePriceWars(input.priceWars, at.year, at.quarter).some(w => w.firmId === r.id);
  const isNew = moves.some(m => m.kind === "new_model");
  const reviewDue = (now + c.cadenceOffset) % profile.rivalReactionQuarters === 0;
  if (!isNew && !atWar && reviewDue) {
    const top = models[0];
    const cuts = profile.rivalsFightBack ? [c.boldestCut, c.boldestCut / 2] : [0.04];
    const floor = breakEven(top.spec) * 1.02;
    const best = [0, ...cuts.map(x => -x), 0.05]
      .map(change => ({ change, price: Math.max(Math.round(top.listPrice! * (1 + change)), Math.ceil(floor)) }))
      .map(o => ({ ...o, value: outlook([{ ...top, price: o.price, listPrice: o.price }, ...models.slice(1)]) }))
      .reduce((a, b) => (b.value > a.value * (a.change === 0 ? 1.01 : 1) ? b : a));
    if (best.price !== top.listPrice) {
      const cut = best.price < top.listPrice!;
      say({
        kind: cut ? "price_cut" : "price_hike", model: top.name, from: top.listPrice, to: best.price,
        ...(cut ? (loss.lost ? { reason: "lost_customers" as const, other: loss.to } : { reason: "better_profit" as const })
          : { reason: "more_demand" as const }),
      });
      models = [{ ...top, price: best.price, listPrice: best.price }, ...models.slice(1)];
    }
  }
  // Ältere Geräte werden still billiger, aber nie unter Kosten verkauft.
  models = models.map((m, i) => {
    if (i === 0) return m;
    const price = Math.round(Math.max(breakEven(m.spec) * 1.02, m.listPrice! * 0.95));
    return { ...m, price, listPrice: price };
  });

  // --- Sparen --------------------------------------------------------------
  const runningCosts = c.overhead * infl;
  if ((r.lossQuarters ?? 0) > 0 && r.lossQuarters! % LOSSES_BEFORE_LAYOFFS === 0 && overheadFactor > 0.5) {
    overheadFactor = Math.max(0.5, overheadFactor - 0.2);
    reputation -= 3;
    say({ kind: "layoffs", reason: "losses" });
  } else if ((r.lossQuarters ?? 0) === 0 && overheadFactor < 1) {
    overheadFactor = Math.min(1, overheadFactor + 0.05);
  }

  // --- Werbung -------------------------------------------------------------
  let marketing = Math.max(c.adMinimum * infl, books.revenue * c.adShare);
  const unknown = (r.awareness ?? 0) < 0.5 && cash > runningCosts * 8;
  if (unknown) marketing *= 1.5;
  marketing = cash < runningCosts * 2 ? c.adMinimum * infl * 0.3 : Math.min(marketing, cash * 0.15);
  if (unknown && marketing > r.marketingBudget * 1.3) say({ kind: "marketing_push", reason: "unknown_brand" });

  // --- Preiskrieg: der Marktführer verkauft vorübergehend unter Liste ------
  if (atWar) {
    const factor = 1 - PRICE_WAR_CUT * input.priceWarDampen;
    models = models.map(m => ({ ...m, price: Math.round(m.listPrice! * factor) }));
  }

  // --- Eingestellte Geräte gehen an den Restpostenhändler -------------------
  const dropped = r.models.filter(m => !models.some(x => x.name === m.name));
  const clearance = clearanceValue(dropped);
  cash += clearance;
  const writeOff = stockValue(r.models) - stockValue(models);
  books = {
    ...books, clearance, stockChange: books.stockChange - writeOff, profit: books.profit + clearance - writeOff,
  };

  // --- Volles Lager: befristeter Nachlass, bis es zum Absatz passt ----------
  const listed = expectedSales(models);
  const crowded = models.filter(m => stockOf(m) > listed[m.name] * FULL_STOCK);
  for (const m of crowded) {
    const offer = (discount: number) => Math.round(Math.min(m.price, m.listPrice! * (1 - discount)));
    const enough = CLEARANCE_DISCOUNTS.find(d =>
      expectedSales(models.map(x => x.name === m.name ? { ...m, price: offer(d) } : x))[m.name] * FULL_STOCK >= stockOf(m));
    const price = offer(enough ?? CLEARANCE_DISCOUNTS.at(-1)!);
    models = models.map(x => x.name === m.name ? { ...m, price } : x);
  }
  // Gemeldet wird der Nachlass auf das größte Lager.
  const biggest = models.filter(m => crowded.some(x => x.name === m.name && m.price < x.price)).sort((a, b) => stockOf(b) - stockOf(a))[0];
  if (biggest) say({ kind: "clearance_sale", reason: "full_stock", model: biggest.name, from: biggest.listPrice, to: biggest.price });

  // --- Menge fürs nächste Quartal ------------------------------------------
  const units = expectedSales(models);
  models = models.map(m => ({ ...m, productionPlan: recommendQuantity(units[m.name] * PRODUCTION_RESERVE, stockOf(m)) }));

  // --- Kapazität fürs übernächste Quartal: Reservierung und eigene Montage ---
  const later = nextQuarter(at.year, at.quarter);
  const laterUnits = previewSales({ ...later, firms: input.firms, demand: input.demand }, r.id)(models.map(m => ({ id: m.name, device: toDevice(m) })));
  let capacity = r.capacity!;
  const material = models.reduce((s, m) => s + units[m.name] * rivalMaterial(m.spec!, at.year, at.quarter) * partsIndex, 0)
    / Math.max(1, models.reduce((s, m) => s + units[m.name], 0));
  const payback = linePayback(capacity, input.unitHistory[r.id] ?? [], material, at.year);
  if (capacity.building.length === 0 && payback !== null && payback <= LINE_PAYBACK_QUARTERS && cash > lineCost(at.year) * LINE_CASH_MULTIPLE) {
    capacity = { ...capacity, building: [LINE.buildQuarters] };
    say({ kind: "new_line", reason: "cheaper_units" });
  }
  // --- Großprojekte: nach derselben Schätzung, die auch der Spieler sieht ----
  let projects = r.projects ?? {};
  const firm = projectFirm(r.revenueHistory, books.production - books.stockChange);
  const project = bestProject(projects, firm, at.year, at.quarter, cash * c.riskAppetite);
  if (project) {
    projects = startProject(projects, project, firm.yearRevenue);
    say({ kind: "new_project", reason: "long_term", project });
  }
  const funds = cash + creditLimit({ revenues: r.revenueHistory ?? [], stock: stockValue(models) })
    + models.reduce((s, m) => s + units[m.name] * m.price, 0);
  const capacityPlan = recommendBooking(
    capacity, models.reduce((s, m) => s + laterUnits[m.name], 0), affordableUnits(funds, material));

  const pull = characterOf(r.id)!.reputation - reputation;
  return {
    ...r, models, cash, books, capacity, capacityPlan, supply, projects, generation, overheadFactor, moves,
    reputation: Math.max(0, Math.min(100, reputation + pull * 0.1)),
    image: nextImage(r.image ?? 0, input.firms.find(f => f.id === r.id)?.devices ?? [], input.market.units[r.id] ?? {}, year, quarter),
    marketingBudget: Math.round(marketing),
    segmentShares: Object.fromEntries(input.firms.map(f =>
      [f.id, segmentUnitsOf(input.market, f.id)[r.segment!] / Math.max(1, input.market.buyers[r.segment!])])),
  };
}

/** Meistverkauftes fremdes Gerät in der Hauptzielgruppe, sofern es alle Teile frei zu kaufen gibt. */
function bestSellerToCopy(
  r: Competitor, input: RivalTurnInput, at: { year: number; quarter: number },
): (RivalDesign & { other: string }) | null {
  const best = input.firms.filter(f => f.id !== r.id)
    .flatMap(f => f.devices.map(d => ({ firm: f.id, device: d.device, units: input.market.units[f.id]?.[d.id]?.[r.segment!] ?? 0 })))
    .sort((a, b) => b.units - a.units)[0];
  if (!best || best.units === 0) return null;
  const { cpu, gpu, ram, sound, accessories = [] } = best.device;
  const names = [cpu, gpu, ram, sound, ...accessories].filter((n): n is string => !!n);
  const onSale = [...partsOnSale(at.year, at.quarter), ...chipParts(r.chips, at.year, at.quarter)];
  const components = names.map(n => onSale.find(p => p.name === n));
  if (components.some(p => !p)) return null;
  return {
    spec: { cpu, gpu, ram, sound, accessories: [...accessories] },
    components: components as RivalDesign["components"], other: best.firm,
  };
}
