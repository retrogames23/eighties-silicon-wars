// ============================================================================
// CompetitorAI — Produktpalette der Rivalen.
//
// Jede Firma baut ihre Rechner aus denselben Bauteilen wie der Spieler und
// bringt sie im festen Takt heraus. Wie viel sie davon verkauft, entscheidet
// allein der gemeinsame Markt (Market.ts), nicht mehr der Kalender.
//
// Rein deterministisch aus (Jahr, Quartal, Schwierigkeit, Preiskriegen).
// ============================================================================

import type { Competitor, CompetitorModel } from "@/lib/game/GameMechanics";
import type { DifficultyProfile } from "@/lib/game/Difficulty";
import { quarterIndex } from "@/lib/game/Difficulty";
import { DISRUPTIONS, PRICE_WAR_CUT, SEG_LEADER, activePriceWars, type PriceWar } from "@/lib/game/LateGame";
import type { MarketFirm } from "@/lib/game/Market";
import { EconomyModel } from "@/components/EconomyModel";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

export type RivalSegment = "gamer" | "business" | "workstation";

interface FirmBlueprint {
  id: string;
  name: string;
  segment: RivalSegment;
  /** Höchstkosten je Bauteil 1983 und Zuwachs pro Jahr ($). */
  partBudget: number;
  partBudgetPerYear: number;
  /** Verkaufspreis = Materialkosten × Aufschlag. */
  markup: number;
  /** Liefert die Firma einen Monitor mit? */
  withDisplay: boolean;
  /** Offset im Release-Takt (Quartale), damit nicht alle gleichzeitig starten. */
  cadenceOffset: number;
  reputation: number;
  /** Bekanntheit (0..1). */
  awareness: number;
  series: string;
}

const FIRMS: FirmBlueprint[] = [
  {
    id: "apple", name: "Apple Computer", segment: "workstation",
    partBudget: 150, partBudgetPerYear: 110, markup: 2.0, withDisplay: true,
    cadenceOffset: 2, reputation: 75, awareness: 0.8, series: "Apple",
  },
  {
    id: "commodore", name: "Commodore", segment: "gamer",
    partBudget: 70, partBudgetPerYear: 30, markup: 1.65, withDisplay: false,
    cadenceOffset: 0, reputation: 65, awareness: 0.9, series: "CBM",
  },
  {
    id: "ibm", name: "IBM", segment: "business",
    partBudget: 200, partBudgetPerYear: 140, markup: 2.1, withDisplay: true,
    cadenceOffset: 3, reputation: 85, awareness: 0.95, series: "PC",
  },
  {
    id: "atari", name: "Atari", segment: "gamer",
    partBudget: 85, partBudgetPerYear: 40, markup: 1.7, withDisplay: false,
    cadenceOffset: 1, reputation: 58, awareness: 0.8, series: "XL",
  },
];

const CASE_COST = 60;
/** Lebensdauer eines Rivalenmodells am Markt (Quartale). */
const MODEL_LIFETIME_Q = 14;
/** Maximal gleichzeitig aktive Modelle pro Firma. */
const MAX_ACTIVE_PER_FIRM = 3;

const inflation = (year: number) => Math.pow(1.03, Math.max(0, year - 1983));

function yearQuarterFromIndex(idx: number): { year: number; quarter: number } {
  return { year: 1983 + Math.floor(idx / 4), quarter: ((idx % 4) + 4) % 4 + 1 };
}

/** Bestes Bauteil, das zum Erscheinungstermin zu kaufen ist und ins Budget passt. */
function pick(parts: HardwareComponent[], type: HardwareComponent["type"], maxCost: number): HardwareComponent | undefined {
  const all = parts.filter(p => p.type === type && p.available);
  const affordable = all.filter(p => p.cost <= maxCost);
  if (affordable.length === 0) return all.sort((a, b) => a.cost - b.cost)[0];
  return affordable.sort((a, b) => b.performance - a.performance)[0];
}

function buildFirmModels(
  fb: FirmBlueprint, profile: DifficultyProfile, year: number, quarter: number, priceFactor: number,
): CompetitorModel[] {
  const now = quarterIndex(year, quarter);
  const cadence = Math.max(3, profile.aiReleaseCadenceQuarters);
  const models: CompetitorModel[] = [];

  // Generation −1: Jede Firma ist 1983 schon mit einem Vorjahresgerät am Markt.
  for (let gen = -1; ; gen++) {
    const releaseIdx = fb.cadenceOffset + gen * cadence;
    if (releaseIdx > now) break;
    const age = now - releaseIdx;
    if (age >= MODEL_LIFETIME_Q) continue;
    const { year: ry, quarter: rq } = yearQuarterFromIndex(releaseIdx);

    // Stärkere Rivalen (Schwierigkeit) leisten sich bessere Teile und knappere Preise.
    const budget = (fb.partBudget + Math.max(0, ry - 1983) * fb.partBudgetPerYear) * profile.aiAggression * inflation(ry);
    const market = HardwareManager.getAvailableComponents(...(ry < 1983 ? [1983, 1] as const : [ry, rq] as const));
    const parts = {
      cpu: pick(market, "cpu", budget), gpu: pick(market, "gpu", budget),
      memory: pick(market, "memory", budget * 1.8), sound: pick(market, "sound", budget * 0.6),
      storage: pick(market, "storage", budget),
      display: fb.withDisplay ? pick(market, "display", budget * 1.5) : undefined,
    };
    const used = Object.values(parts).filter((p): p is HardwareComponent => !!p);
    const spec = {
      cpu: parts.cpu!.name, gpu: parts.gpu?.name, ram: parts.memory!.name, sound: parts.sound?.name,
      accessories: [parts.storage?.name, parts.display?.name].filter((n): n is string => !!n),
    };
    // Dieselbe Kostenrechnung wie beim Spieler: Sinkende Bauteilpreise machen auch Rivalen billiger.
    const material = EconomyModel.calculateBOMCostsWithDecay({ ...spec, case: { price: CASE_COST } }, year, quarter);

    models.push({
      name: `${fb.series} ${1100 + gen * 100}`,
      price: Math.round(material * fb.markup * (1.15 - 0.15 * profile.aiAggression) * priceFactor),
      performance: Math.round(used.reduce((s, p) => s + p.performance, 0) / used.length),
      releaseYear: ry,
      releaseQuarter: rq,
      unitsSold: 0,
      spec,
    });
  }
  return models.reverse().slice(0, MAX_ACTIVE_PER_FIRM);
}

/**
 * Produktpalette aller Rivalen zum Zeitpunkt (year, quarter), ohne Verkäufe.
 * `priceWarDampen` mildert laufende Preiskriege (Händlernetz des Spielers).
 */
export function getCompetitorsAt(
  profile: DifficultyProfile, year: number, quarter: number, priceWars: PriceWar[] = [], priceWarDampen = 1,
): Competitor[] {
  const wars = activePriceWars(priceWars, year, quarter);
  return FIRMS.map(fb => {
    const atWar = wars.some(w => w.firmId === fb.id);
    return {
      id: fb.id,
      name: fb.name,
      segment: fb.segment,
      marketShare: 0,
      reputation: fb.reputation,
      awareness: fb.awareness,
      marketingBudget: Math.round(300_000 * inflation(year) * profile.aiAggression),
      developmentBudget: Math.round(400_000 * inflation(year) * profile.aiAggression),
      models: buildFirmModels(fb, profile, year, quarter, atWar ? 1 - PRICE_WAR_CUT * priceWarDampen : 1),
    };
  });
}

/** Rivalen als Marktteilnehmer. Neuheiten (Macintosh, PS/2 …) geben ihrer Firma zeitweise mehr Zugkraft. */
export function toMarketFirms(
  competitors: Competitor[], profile: DifficultyProfile, year: number, quarter: number,
): MarketFirm[] {
  const now = quarterIndex(year, quarter);
  return competitors.map(c => {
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
      awareness: c.awareness ?? 0.6,
      reputation: { gamer: c.reputation, business: c.reputation, workstation: c.reputation },
      pull,
      devices: c.models.filter(m => m.spec).map(m => ({
        id: m.name,
        device: { ...m.spec!, price: m.price, releaseYear: m.releaseYear, releaseQuarter: m.releaseQuarter },
      })),
    };
  });
}
