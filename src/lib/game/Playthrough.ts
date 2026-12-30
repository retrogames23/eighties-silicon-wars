// ============================================================================
// Playthrough — alles, was zu EINER Partie gehört und nicht zum Benutzerkonto.
//
// Team, Kredite, VC-Runden, Personas, Welt-Events und Presse liegen im
// Spielstand selbst. Ein neues Spiel beginnt damit wirklich leer, und ein
// geladener Spielstand bringt genau sein damaliges Team und seine damaligen
// Schulden mit. (Früher: Tabellen je Benutzer, von allen Partien geteilt.)
// ============================================================================

import type { StaffMember } from "@/services/StaffService";
import type { Loan, VcRound } from "@/types/financing";
import type { AiCompetitor } from "@/services/CompetitorsService";
import type { AiWorldEvent } from "@/services/LivingWorldService";

export interface PressArticle {
  id: string;
  game_year: number;
  game_quarter: number;
  category: string;
  headline: string;
  body: string;
  source_event_id?: string | null;
}

export interface PlaythroughData {
  staff: StaffMember[];
  loans: Loan[];
  vcRounds: VcRound[];
  aiCompetitors: AiCompetitor[];
  worldEvents: AiWorldEvent[];
  pressArticles: PressArticle[];
}

/** Frischer Partie-Zustand ohne Altlasten. */
export function emptyPlaythrough(): PlaythroughData {
  return { staff: [], loans: [], vcRounds: [], aiCompetitors: [], worldEvents: [], pressArticles: [] };
}

/** Spielstände von vor der Umstellung kennen diese Felder noch nicht. */
export function isLegacySave(gs: Partial<PlaythroughData>): boolean {
  return !Array.isArray(gs.staff);
}

/** Eindeutige ID, auch in Umgebungen ohne crypto.randomUUID (http). */
export function newId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `${prefix}-${uuid ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`}`;
}

/**
 * Früher bekamen alle im selben Quartal entworfenen Modelle dieselbe ID —
 * Verkäufe und "Einstellen" trafen dann alle zugleich. Alte Spielstände werden
 * beim Laden repariert.
 */
export function withUniqueModelIds<T extends { id: string }>(models: T[]): T[] {
  const seen = new Set<string>();
  return models.map(m => {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      return m;
    }
    let n = 2;
    while (seen.has(`${m.id}-${n}`)) n++;
    const id = `${m.id}-${n}`;
    seen.add(id);
    return { ...m, id };
  });
}

/** So viele Quartale bleiben abgelaufene Events und Artikel im Spielstand. */
const KEEP_HISTORY_QUARTERS = 4;

function isRecent(x: { game_year: number; game_quarter: number }, year: number, quarter: number): boolean {
  return (year - x.game_year) * 4 + (quarter - x.game_quarter) < KEEP_HISTORY_QUARTERS;
}

/** Welt-Events, die in diesem Quartal auf die Verkäufe wirken. */
export function activeWorldEvents(events: AiWorldEvent[] | undefined): AiWorldEvent[] {
  return (events ?? []).filter(e => e.remaining_quarters > 0);
}

/** Quartalsende: Restlaufzeit herunterzählen und alte Einträge aussortieren. */
export function tickWorldEvents(events: AiWorldEvent[], year: number, quarter: number): AiWorldEvent[] {
  return events
    .map(e => ({ ...e, remaining_quarters: Math.max(0, e.remaining_quarters - 1) }))
    .filter(e => e.remaining_quarters > 0 || isRecent(e, year, quarter));
}

export function recentPress(articles: PressArticle[], year: number, quarter: number): PressArticle[] {
  return articles.filter(a => isRecent(a, year, quarter));
}
