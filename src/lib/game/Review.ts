// Testbericht: bewertet ein Gerät nach denselben Regeln, nach denen die Käufer entscheiden.
// Hier entsteht keine eigene Note. Jede Zahl stammt aus der Technik-Rechnung der
// Zielgruppen (EconomyModel.appealBreakdown) oder aus dem heutigen Markt (MarketView).

import { EconomyModel, type AppealBreakdown } from "@/components/EconomyModel";
import { baseBuyers, caseAspect, MARKET_SEGMENTS, ORDINARY_CASE, type MarketDevice, type MarketSegment } from "@/lib/game/Market";
import type { MarketView } from "@/lib/game/MarketView";

/** Note; der Text steht unter reviews:rating. */
export type Rating = "excellent" | "outstanding" | "veryGood" | "good" | "satisfactory" | "sufficient" | "weak" | "poor";

export interface AudienceReview extends AppealBreakdown {
  segment: MarketSegment;
  /** Technik-Wert (0..100), wie ihn diese Käufer sehen. */
  score: number;
  rating: Rating;
  /** Wirkung des Gehäuses auf diese Käufer. */
  caseFit: "better" | "ordinary" | "worse";
  /** Anteil (0..1), der das Gerät zu diesem Preis gegen die heutige Konkurrenz kaufen würde. */
  interest: number;
}

export interface Review {
  /** Note der Zielgruppe, der die Technik am besten gefällt: Niemand muss es allen recht machen. */
  score: number;
  best: MarketSegment;
  audiences: AudienceReview[];
  /** Verkäufe je Quartal, wenn das Gerät heute im Handel wäre. */
  expectedUnits: number;
  /** Schlüssel unter reviews:verdict. */
  verdict: string[];
}

export function ratingOf(score: number): Rating {
  if (score >= 95) return "excellent";
  if (score >= 90) return "outstanding";
  if (score >= 80) return "veryGood";
  if (score >= 70) return "good";
  if (score >= 60) return "satisfactory";
  if (score >= 50) return "sufficient";
  if (score >= 40) return "weak";
  return "poor";
}

/** Zielgruppen, die es schon gibt: Workstations erst ab 1987. */
export const activeSegments = (year: number, quarter: number): MarketSegment[] =>
  MARKET_SEGMENTS.filter(s => baseBuyers(s, year, quarter) > 0);

type Parts = Omit<MarketDevice, "price" | "releaseYear" | "releaseQuarter">;

/** Note je Zielgruppe und die beste davon. Der Testwert in der Werkbank ist dieselbe Zahl. */
export function rateParts(device: Parts, year: number, quarter: number): { score: number; best: MarketSegment; scores: { segment: MarketSegment; score: number }[] } {
  const scores = activeSegments(year, quarter).map(segment =>
    ({ segment, score: Math.round(EconomyModel.calculateSegmentAppeal(device, segment, year, quarter)) }));
  const best = scores.reduce((a, b) => b.score > a.score ? b : a);
  return { score: best.score, best: best.segment, scores };
}

export function reviewDevice(device: MarketDevice & { id: string }, market: MarketView): Review {
  const { year, quarter } = market;
  const { score, best, scores } = rateParts(device, year, quarter);
  const audiences = scores.map(({ segment, score }): AudienceReview => {
    const look = device.case?.[caseAspect(segment)] ?? ORDINARY_CASE;
    return {
      segment, score, rating: ratingOf(score),
      ...EconomyModel.appealBreakdown(device, segment, year, quarter),
      caseFit: look > ORDINARY_CASE ? "better" : look < ORDINARY_CASE ? "worse" : "ordinary",
      interest: market.interest(device, segment, device.id),
    };
  });
  const lead = score >= 90 ? "exceptional" : score >= 80 ? "veryGood" : score >= 70 ? "solid" : score >= 60 ? "basic" : "weak";
  return {
    score, best, audiences,
    expectedUnits: market.expectedUnits(device, device.id),
    verdict: [`lead.${lead}`, score >= 60 ? `best.${best}` : "nothing"],
  };
}
