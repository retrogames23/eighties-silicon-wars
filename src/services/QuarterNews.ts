// Stellt die Zeitung eines Quartals zusammen: Ereignisse des Spiels und geschriebene Artikel.
import type { NewsEvent } from "@/data/NewsEvents";
import type { PressArticle } from "@/lib/game/Playthrough";

const CATEGORIES = ["tech", "market", "world", "competitor"] as const;
const categoryOf = (c: string): NewsEvent["category"] => CATEGORIES.find(k => k === c) ?? "world";

/**
 * Artikel zu Ereignissen stehen vorn, dann die Meldungen des Quartals,
 * Meldungen über Rivalen zum Schluss.
 */
export function mergePress(news: NewsEvent[], articles: PressArticle[], year: number, quarter: number): NewsEvent[] {
  const written = articles
    .filter(a => a.game_year === year && a.game_quarter === quarter)
    .map(a => ({ id: `ai-${a.id}`, year, quarter, category: categoryOf(a.category), headline: a.headline, content: a.body }));
  return [
    ...written.filter(n => n.category !== "competitor"), ...news,
    ...written.filter(n => n.category === "competitor"),
  ];
}
