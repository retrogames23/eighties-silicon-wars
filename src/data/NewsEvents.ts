// Meldungen der Quartalszeitung. Sie erzählen nur und wirken nie auf die Rechnung.
import { quarterRng } from "@/lib/game/rng";

export interface NewsEvent {
  id: string;
  quarter: number;
  year: number;
  category: "tech" | "market" | "world" | "competitor";
  headline: string;
  content: string;
}

/** Was wirklich geschah. Die Texte stehen unter news:static.<id>. */
export const NEWS_EVENTS: Omit<NewsEvent, "headline" | "content">[] = [
  { id: "1983q1_world1", year: 1983, quarter: 1, category: "world" },
  { id: "1983q1_tech1", year: 1983, quarter: 1, category: "tech" },
  { id: "1983q2_competitor1", year: 1983, quarter: 2, category: "competitor" },
  { id: "1983q3_market1", year: 1983, quarter: 3, category: "market" },
  { id: "1983q4_world2", year: 1983, quarter: 4, category: "world" },
  { id: "1984q1_tech2", year: 1984, quarter: 1, category: "tech" },
  { id: "1984q1_world3", year: 1984, quarter: 1, category: "world" },
  { id: "1984q2_competitor2", year: 1984, quarter: 2, category: "competitor" },
  { id: "1984q3_market2", year: 1984, quarter: 3, category: "market" },
  { id: "1984q4_world4", year: 1984, quarter: 4, category: "world" },
  { id: "1985q1_tech3", year: 1985, quarter: 1, category: "tech" },
  { id: "1985q3_competitor3", year: 1985, quarter: 3, category: "competitor" },
  { id: "1985q3_world5", year: 1985, quarter: 3, category: "world" },
  { id: "1985q4_market3", year: 1985, quarter: 4, category: "market" },
  { id: "1986q1_world6", year: 1986, quarter: 1, category: "world" },
  { id: "1986q2_tech4", year: 1986, quarter: 2, category: "tech" },
  { id: "1986q3_competitor4", year: 1986, quarter: 3, category: "competitor" },
  { id: "1986q4_world7", year: 1986, quarter: 4, category: "world" },
  { id: "1988q2_gui", year: 1988, quarter: 2, category: "tech" }, // kündigt die Regel aus ParadigmEvents an (GUI_YEAR)
];

/** Für Quartale ohne eigenes Ereignis; Texte unter news:headlines.<key> und news:content.<key>. */
export const FILLER_NEWS: { key: string; category: NewsEvent["category"] }[] = [
  { key: "marketGrowth", category: "market" },
  { key: "priceWar", category: "market" },
  { key: "newSegments", category: "market" },
  { key: "retailBoom", category: "market" },
  { key: "softwareProfit", category: "market" },
  { key: "marketStability", category: "market" },
  { key: "techBreakthrough", category: "tech" },
  { key: "graphicsRevolution", category: "tech" },
  { key: "memoryAdvance", category: "tech" },
  { key: "audioQuality", category: "tech" },
  { key: "storageDouble", category: "tech" },
  { key: "competitorExpansion", category: "competitor" },
  { key: "internationalPush", category: "competitor" },
  { key: "mergerRumors", category: "competitor" },
  { key: "newEntrant", category: "competitor" },
  { key: "tradeAgreements", category: "world" },
  { key: "educationReform", category: "world" },
  { key: "economicBoom", category: "world" },
  { key: "culturalShift", category: "world" },
];

/** Reihenfolge der Füllmeldungen in dieser Partie: Keine wiederholt sich, bevor alle dran waren. */
function fillerOrder(salt?: string | null) {
  const rng = quarterRng("news", 0, 0, salt);
  return FILLER_NEWS.map(news => ({ news, at: rng() })).sort((a, b) => a.at - b.at).map(({ news }) => news);
}

/** Die Meldungen eines Quartals. Rein: Auch die Prognose rechnet das Quartal, und die Runde muss danach dasselbe ergeben. */
export function newsForQuarter(year: number, quarter: number, salt?: string | null): NewsEvent[] {
  const events = NEWS_EVENTS.filter(e => e.year === year && e.quarter === quarter);
  if (events.length > 0) return events.map(e => ({ ...e, headline: `news:static.${e.id}.headline`, content: `news:static.${e.id}.content` }));
  const { key, category } = fillerOrder(salt)[(year * 4 + quarter) % FILLER_NEWS.length];
  return [{ id: `${year}q${quarter}_${key}`, year, quarter, category, headline: `news:headlines.${key}`, content: `news:content.${key}` }];
}
