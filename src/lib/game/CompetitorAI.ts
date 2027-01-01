// ============================================================================
// CompetitorAI — die sieben Rivalen: Charakter, Startzustand, Geräte.
//
// Jede Firma steht mit Kasse, Geräten, Bekanntheit und Ruf im Spielstand
// (`gameState.competitors`). Was sie nach einem Quartal verdient und entscheidet,
// steht in RivalTurn.ts; was sie verkauft, entscheidet allein Market.ts.
// ============================================================================

import type { Competitor, CompetitorModel, CustomChip } from "@/lib/game/types";
import type { DifficultyProfile } from "@/lib/game/Difficulty";
import { quarterIndex } from "@/lib/game/Difficulty";
import { DISRUPTIONS, SEG_LEADER } from "@/lib/game/LateGame";
import { awarenessToReach, ORDINARY_CASE_COST, usualBuyers, type MarketFirm } from "@/lib/game/Market";
import { projectBonus } from "@/lib/game/Projects";
import { loyaltyOf } from "@/lib/game/Family";
import { stockOf } from "@/lib/game/Production";
import { EconomyModel } from "@/components/EconomyModel";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

export type RivalSegment = "gamer" | "business" | "workstation";
export type RivalSpec = NonNullable<CompetitorModel["spec"]>;

export interface RivalCharacter {
  id: string;
  name: string;
  /** Hauptzielgruppe: Hier misst die Firma, ob sie Kunden verliert. */
  segment: RivalSegment;
  series: string;
  /** Höchstkosten je Bauteil 1983 und Zuwachs pro Jahr ($). */
  partBudget: number;
  partBudgetPerYear: number;
  /** Bauteil-Budgets, die beim Entwurf verglichen werden (Vielfache des Budgets). */
  ambition: number[];
  /** Üblicher Verkaufspreis = Materialkosten × Aufschlag. */
  markup: number;
  withDisplay: boolean;
  /** Offset im Release-Takt (Quartale), damit nicht alle gleichzeitig starten. */
  cadenceOffset: number;
  /** Entwicklungstempo: Vielfaches des Takts der Schwierigkeitsstufe. */
  cadence: number;
  /** Was ihr ein Kunde über den Gewinn hinaus wert ist (Anteil des Preises). */
  hungerForShare: number;
  /** Größte Preissenkung in einem Quartal. */
  boldestCut: number;
  /** Baut den Verkaufsschlager der anderen nach. */
  copies: boolean;
  /** Anteil der Kasse, den sie höchstens in ein neues Gerät steckt. */
  riskAppetite: number;
  /** Werbung: Anteil am Umsatz und Mindestbetrag (1983er $). */
  adShare: number;
  adMinimum: number;
  /** Laufende Kosten je Quartal ohne Verkäufe (1983er $). */
  overhead: number;
  startCash: number;
  reputation: number;
  /** Bekanntheit 1983 (0..1). */
  awareness: number;
}

export const RIVALS: RivalCharacter[] = [
  {
    // Premium: hält Preise, setzt auf Technik.
    id: "apple", name: "Apple Computer", segment: "workstation", series: "Apple",
    partBudget: 150, partBudgetPerYear: 110, ambition: [1, 1.5], markup: 2.0, withDisplay: true,
    cadenceOffset: 2, cadence: 1, hungerForShare: 0, boldestCut: 0.06, copies: false, riskAppetite: 0.5,
    adShare: 0.07, adMinimum: 250_000, overhead: 400_000, startCash: 20_000_000, reputation: 75, awareness: 0.75,
  },
  {
    // Masse: verteidigt Stückzahlen mit dem Preis.
    id: "commodore", name: "Commodore", segment: "gamer", series: "CBM",
    partBudget: 70, partBudgetPerYear: 30, ambition: [0.5, 0.8, 1.2], markup: 1.65, withDisplay: false,
    cadenceOffset: 0, cadence: 1, hungerForShare: 0.12, boldestCut: 0.15, copies: false, riskAppetite: 0.5,
    adShare: 0.05, adMinimum: 250_000, overhead: 350_000, startCash: 15_000_000, reputation: 65, awareness: 0.85,
  },
  {
    // Marktführer im Büro: groß, teuer, bewegt sich in kleinen Schritten.
    id: "ibm", name: "IBM", segment: "business", series: "PC",
    partBudget: 200, partBudgetPerYear: 140, ambition: [1, 1.3, 1.7], markup: 2.1, withDisplay: true,
    cadenceOffset: 3, cadence: 1, hungerForShare: 0, boldestCut: 0.08, copies: false, riskAppetite: 0.4,
    adShare: 0.06, adMinimum: 350_000, overhead: 800_000, startCash: 35_000_000, reputation: 80, awareness: 0.92,
  },
  {
    // Heimcomputer mit etwas mehr Technik.
    id: "atari", name: "Atari", segment: "gamer", series: "XL",
    partBudget: 85, partBudgetPerYear: 40, ambition: [0.6, 1, 1.4], markup: 1.7, withDisplay: false,
    cadenceOffset: 1, cadence: 1, hungerForShare: 0.06, boldestCut: 0.12, copies: false, riskAppetite: 0.6,
    adShare: 0.05, adMinimum: 200_000, overhead: 250_000, startCash: 8_000_000, reputation: 58, awareness: 0.75,
  },
  {
    // Konservativ: selten neue Geräte, solide Bilanz.
    id: "bluechip", name: "BlueChip Industries", segment: "business", series: "BC",
    partBudget: 130, partBudgetPerYear: 90, ambition: [0.8, 1, 1.4], markup: 2.0, withDisplay: true,
    cadenceOffset: 1, cadence: 1.5, hungerForShare: 0, boldestCut: 0.05, copies: false, riskAppetite: 0.25,
    adShare: 0.04, adMinimum: 80_000, overhead: 200_000, startCash: 8_000_000, reputation: 65, awareness: 0.4,
  },
  {
    // Risikofreudig: viel Technik für wenig Geld, kaum Reserven.
    id: "garage", name: "Pixel Garage", segment: "gamer", series: "Pixel",
    partBudget: 110, partBudgetPerYear: 60, ambition: [1, 1.5, 2.2], markup: 1.5, withDisplay: false,
    cadenceOffset: 2, cadence: 0.8, hungerForShare: 0.08, boldestCut: 0.1, copies: false, riskAppetite: 0.9,
    adShare: 0.05, adMinimum: 25_000, overhead: 60_000, startCash: 700_000, reputation: 55, awareness: 0.12,
  },
  {
    // Preisbrecher: baut Erfolge nach und unterbietet sie.
    id: "crimson", name: "Crimson Systems", segment: "business", series: "CR",
    partBudget: 90, partBudgetPerYear: 55, ambition: [0.5, 1], markup: 1.5, withDisplay: false,
    cadenceOffset: 0, cadence: 1, hungerForShare: 0.15, boldestCut: 0.18, copies: true, riskAppetite: 0.7,
    adShare: 0.08, adMinimum: 80_000, overhead: 90_000, startCash: 4_000_000, reputation: 45, awareness: 0.3,
  },
];

export const characterOf = (id: string): RivalCharacter | undefined => RIVALS.find(r => r.id === id);

/** Maximal gleichzeitig angebotene Modelle pro Firma und ihre Lebensdauer. */
export const MAX_RIVAL_MODELS = 3;
export const MODEL_LIFETIME_Q = 12;

export const inflationAt = (year: number) => EconomyModel.getInflationFactor(year);

function yearQuarterFromIndex(idx: number): { year: number; quarter: number } {
  return { year: 1983 + Math.floor(idx / 4), quarter: ((idx % 4) + 4) % 4 + 1 };
}

export const releaseCadence = (c: RivalCharacter, profile: DifficultyProfile) =>
  Math.max(3, Math.round(profile.aiReleaseCadenceQuarters * c.cadence));

/** Bestes Bauteil, das zu kaufen ist und ins Budget passt. */
function pick(parts: HardwareComponent[], type: HardwareComponent["type"], maxCost: number): HardwareComponent | undefined {
  const all = parts.filter(p => p.type === type);
  const affordable = all.filter(p => p.cost <= maxCost);
  if (affordable.length === 0) return all.sort((a, b) => a.cost - b.cost)[0];
  return affordable.sort((a, b) => b.performance - a.performance)[0];
}

const partsCache = new Map<string, HardwareComponent[]>();

/** Freie Bauteile am Markt. Eigene Chips des Spielers gehören nicht dazu. */
export function partsOnSale(year: number, quarter: number): HardwareComponent[] {
  const key = year < 1983 ? "1983-1" : `${year}-${quarter}`;
  if (!partsCache.has(key)) {
    const [y, q] = key.split("-").map(Number);
    partsCache.set(key, HardwareManager.getAvailableComponents(y, q, []).filter(p => p.available));
  }
  return partsCache.get(key)!;
}

/** Chips aus Abkommen, die nur diese Firma verbauen darf. */
export const chipParts = (chips: CustomChip[] | undefined, year: number, quarter: number): HardwareComponent[] =>
  chips?.length ? HardwareManager.getAvailableComponents(year, quarter, chips).filter(p => p.isCustomChip) : [];

export interface RivalDesign {
  spec: RivalSpec;
  components: HardwareComponent[];
}

/** Entwirft ein Gerät mit einem Höchstpreis je Bauteil. */
export function designRival(
  c: RivalCharacter, profile: DifficultyProfile, year: number, quarter: number, ambition = 1,
  withDisplay = c.withDisplay, chips?: CustomChip[],
): RivalDesign {
  // Stärkere Rivalen (Schwierigkeit) leisten sich bessere Teile.
  const budget = (c.partBudget + Math.max(0, year - 1983) * c.partBudgetPerYear)
    * profile.aiAggression * inflationAt(year) * ambition;
  const market = [...partsOnSale(year, quarter), ...chipParts(chips, year, quarter)];
  const cpu = pick(market, "cpu", budget)!;
  const memory = pick(market, "memory", budget * 1.8)!;
  const gpu = pick(market, "gpu", budget);
  const sound = pick(market, "sound", budget * 0.6);
  const storage = pick(market, "storage", budget);
  const display = withDisplay ? pick(market, "display", budget * 1.5) : undefined;
  return {
    spec: {
      cpu: cpu.name, gpu: gpu?.name, ram: memory.name, sound: sound?.name,
      accessories: [storage?.name, display?.name].filter((n): n is string => !!n),
    },
    components: [cpu, memory, gpu, sound, storage, display].filter((p): p is HardwareComponent => !!p),
  };
}

/** Materialkosten eines Rivalengeräts — dieselbe Rechnung wie beim Spieler. */
export const rivalMaterial = (spec: RivalSpec, year: number, quarter: number): number =>
  EconomyModel.calculateBOMCostsWithDecay({ ...spec, case: { price: ORDINARY_CASE_COST } }, year, quarter);

export const averagePartPerformance = (components: HardwareComponent[]): number =>
  Math.round(components.reduce((s, p) => s + p.performance, 0) / Math.max(1, components.length));

/** Übliche Geräte einer Firma zu einem Zeitpunkt (Spielbeginn oder alter Spielstand). */
function seedModels(c: RivalCharacter, profile: DifficultyProfile, year: number, quarter: number): CompetitorModel[] {
  const now = quarterIndex(year, quarter);
  const cadence = releaseCadence(c, profile);
  const models: CompetitorModel[] = [];
  // Generation −1: Jede Firma ist 1983 schon mit einem Vorjahresgerät am Markt.
  for (let gen = -1; c.cadenceOffset + gen * cadence <= now; gen++) {
    const releaseIdx = c.cadenceOffset + gen * cadence;
    if (now - releaseIdx >= MODEL_LIFETIME_Q) continue;
    const released = yearQuarterFromIndex(releaseIdx);
    const { spec, components } = designRival(c, profile, released.year, released.quarter);
    const price = Math.round(rivalMaterial(spec, year, quarter) * c.markup);
    models.push({
      name: `${c.series} ${1100 + gen * 100}`,
      price, listPrice: price,
      performance: averagePartPerformance(components),
      releaseYear: released.year, releaseQuarter: released.quarter,
      unitsSold: 0, spec,
    });
  }
  // Was eine Firma schon anbietet, gehört zusammen.
  const first = models[0];
  for (const m of models) Object.assign(m, { family: first.name, familySince: quarterIndex(first.releaseYear, first.releaseQuarter) });
  return models.reverse().slice(0, MAX_RIVAL_MODELS);
}

/**
 * Die sieben Firmen zu Beginn einer Partie. Auch für Spielstände von früher, in
 * denen Rivalen keine Kasse hatten: Sie steigen mit einem Zustand ein, der zum
 * Jahr passt.
 */
export function seedRivals(profile: DifficultyProfile, year = 1983, quarter = 1): Competitor[] {
  const growth = 1 + 0.5 * Math.max(0, year - 1983);
  return RIVALS.map(c => {
    const models = seedModels(c, profile, year, quarter);
    return {
      id: c.id, name: c.name, segment: c.segment,
      marketShare: 0, reputation: c.reputation,
      awareness: Math.min(0.95, c.awareness + 0.03 * (year - 1983)),
      cash: Math.round(c.startCash * profile.rivalCapital * growth),
      marketingBudget: Math.round(c.adMinimum * inflationAt(year) * growth),
      developmentBudget: 0,
      overheadFactor: 1,
      status: "active" as const,
      generation: Math.max(0, ...models.map(m => Number(m.name.split(" ").pop()))),
      moves: [],
      models,
    };
  });
}

/** Rivalen aus dem Spielstand; Spielstände ohne Kasse werden einmalig ergänzt. */
export function rivalsOf(
  stored: Competitor[] | undefined, profile: DifficultyProfile, year: number, quarter: number,
): Competitor[] {
  const complete = RIVALS.every(c => stored?.some(s => s.id === c.id && typeof s.cash === "number"));
  return complete ? stored! : seedRivals(profile, year, quarter);
}

/** Rivalen als Marktteilnehmer. Neuheiten (Macintosh, PS/2 …) geben ihrer Firma zeitweise mehr Zugkraft. */
export function toMarketFirms(
  competitors: Competitor[], profile: DifficultyProfile, year: number, quarter: number,
): MarketFirm[] {
  const now = quarterIndex(year, quarter);
  const buyers = usualBuyers(year, quarter);
  return competitors.filter(c => c.status !== "bankrupt").map(c => {
    let pull = 1;
    if (profile.rivalsFightBack) {
      for (const d of DISRUPTIONS) {
        const age = now - quarterIndex(d.year, d.quarter);
        if (SEG_LEADER[d.segment] === c.id && age >= 0 && age < d.durationQ) {
          pull += d.pull * profile.aiAggression * (1 - age / d.durationQ);
        }
      }
    }
    return {
      id: c.id,
      awareness: awarenessToReach((c.awareness ?? 0) * 100),
      reputation: { gamer: c.reputation, business: c.reputation, workstation: c.reputation },
      image: c.image ?? 0,
      pull: pull * projectBonus(c.projects).pull,
      loyalty: loyaltyOf(c.owners, buyers),
      devices: c.models.filter(m => m.spec).map(m => ({
        id: m.name, device: toDevice(m), ...(m.produced !== undefined && { stock: stockOf(m) + m.produced }),
      })),
    };
  });
}

export const toDevice = (m: CompetitorModel) =>
  ({ ...m.spec!, price: m.price, releaseYear: m.releaseYear, releaseQuarter: m.releaseQuarter, family: m.family, familySince: m.familySince });
