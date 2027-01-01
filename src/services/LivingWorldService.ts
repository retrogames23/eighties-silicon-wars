/**
 * LivingWorldService
 *
 * Brückenschicht zwischen deterministischer Spielsimulation und KI-Welt-Director.
 *
 * Aufgabe:
 *  - Pro Quartal max. einen LLM-Aufruf für 1–3 neue Welt-Events anstoßen.
 *  - Magnitude (1–5) deterministisch in numerische Effekte (Preis-/Nachfrage-Multiplikatoren) übersetzen.
 *  - Events + Effekte an die Partie zurückgeben (gespeichert im Spielstand).
 *  - Pressartikel asynchron im Hintergrund erzeugen lassen.
 *  - Falls KI nicht verfügbar (Rate-Limit, Fehler) → keine Crashes, das Spiel läuft normal weiter.
 */

import { supabase } from "@/integrations/supabase/client";
import { clampLlmEffect } from "@/lib/game/WorldDirector";
import { newId, type PressArticle } from "@/lib/game/Playthrough";

export type EffectKind =
  | "demand_up"
  | "demand_down"
  | "price_up"
  | "price_down"
  | "tech_unlock"
  | "neutral_news";

export type EventCategory = "tech" | "market" | "world" | "competitor";
export type Segment = "home" | "business" | "workstation" | "gaming" | "education" | "all";

export interface AiWorldEvent {
  id: string;
  game_quarter: number;
  game_year: number;
  category: EventCategory;
  headline: string;
  body: string;
  affected_segments: Segment[];
  magnitude: number;
  duration_quarters: number;
  remaining_quarters: number;
  applied_effects: AppliedEffect;
  created_at: string;
}

export interface AppliedEffect {
  effect_kind: EffectKind;
  price_multiplier: number; // 1.0 = neutral
  demand_delta: number;     // -0.3 .. +0.3
  segments: Segment[];
  rationale: string;
}

interface DirectorEvent {
  category: EventCategory;
  headline: string;
  body: string;
  affected_segments: Segment[];
  magnitude: number;
  duration_quarters: number;
  effect_kind: EffectKind;
  rationale: string;
}

/**
 * Magnitude-Tabelle. Bewusst klein gehalten, damit KI-Welt nie das Balance-Korsett sprengt.
 * Magnitude 1 = Hintergrundrauschen, 5 = historischer Wendepunkt.
 */
const PRICE_DELTA_BY_MAGNITUDE: Record<number, number> = {
  1: 0.02,
  2: 0.05,
  3: 0.08,
  4: 0.12,
  5: 0.18,
};

const DEMAND_DELTA_BY_MAGNITUDE: Record<number, number> = {
  1: 0.01,
  2: 0.03,
  3: 0.06,
  4: 0.10,
  5: 0.15,
};

function magnitudeToEffect(ev: DirectorEvent): AppliedEffect {
  const m = Math.max(1, Math.min(5, Math.round(ev.magnitude)));
  const priceMag = PRICE_DELTA_BY_MAGNITUDE[m] ?? 0;
  const demandMag = DEMAND_DELTA_BY_MAGNITUDE[m] ?? 0;

  let price_multiplier = 1.0;
  let demand_delta = 0;

  switch (ev.effect_kind) {
    case "price_up":
      price_multiplier = 1 + priceMag;
      break;
    case "price_down":
      price_multiplier = 1 - priceMag;
      break;
    case "demand_up":
      demand_delta = +demandMag;
      break;
    case "demand_down":
      demand_delta = -demandMag;
      break;
    case "tech_unlock":
      demand_delta = +demandMag * 0.5;
      price_multiplier = 1 + priceMag * 0.3;
      break;
    case "neutral_news":
    default:
      break;
  }

  // Hartes Korsett: B1-Caps werden im Code erzwungen, nicht im LLM-Prompt.
  // Verhindert, dass Halluzinationen die Balance sprengen.
  return clampLlmEffect({
    effect_kind: ev.effect_kind,
    price_multiplier,
    demand_delta,
    segments: ev.affected_segments,
    rationale: ev.rationale,
  });
}

/**
 * Effekt-Budget pro Quartal:
 * Verhindert, dass mehrere Events zusammen die Wirtschaft sprengen.
 * Wenn die Summe der Magnitudes > 8, werden die Effekte runter-skaliert.
 */
function applyBudget(events: DirectorEvent[]): DirectorEvent[] {
  const total = events.reduce((s, e) => s + (e.magnitude || 0), 0);
  if (total <= 8) return events;
  const scale = 8 / total;
  return events.map(e => ({ ...e, magnitude: Math.max(1, Math.round(e.magnitude * scale)) }));
}

export class LivingWorldService {
  /**
   * Hauptmethode: Wird pro Quartalswechsel aufgerufen. Liefert die neu
   * erzeugten Events; sie wirken ab dem NÄCHSTEN Quartal.
   */
  static async generateQuarterEvents(params: {
    year: number;
    quarter: number;
    /** Events der Partie (neueste zuletzt) — gegen Wiederholungen. */
    known: AiWorldEvent[];
    language: string;
  }): Promise<AiWorldEvent[]> {
    const { year, quarter, known, language } = params;
    const recentHeadlines = known.slice(-8).map(e => e.headline);

    let directorEvents: DirectorEvent[];
    try {
      const { data, error } = await supabase.functions.invoke("world-director", {
        body: { year, quarter, recentHeadlines, language },
      });
      if (error) {
        console.warn("[LivingWorld] director call failed:", error.message);
        return [];
      }
      directorEvents = applyBudget((data as { events?: DirectorEvent[] })?.events ?? []);
    } catch (err) {
      console.warn("[LivingWorld] director invoke threw:", err);
      return [];
    }

    const created_at = new Date().toISOString();
    return directorEvents.map(ev => ({
      id: newId("event"),
      game_quarter: quarter,
      game_year: year,
      category: ev.category,
      headline: ev.headline,
      body: ev.body,
      affected_segments: ev.affected_segments,
      magnitude: ev.magnitude,
      duration_quarters: ev.duration_quarters,
      remaining_quarters: ev.duration_quarters,
      applied_effects: magnitudeToEffect(ev),
      created_at,
    }));
  }

  /**
   * On-Demand: erzeugt fehlende Pressartikel zu den Events eines Quartals,
   * erst wenn der Spieler die Zeitung öffnet. Liefert nur die neuen Artikel.
   */
  static async writeMissingPress(
    events: AiWorldEvent[], articles: PressArticle[], year: number, quarter: number, language: string,
  ): Promise<PressArticle[]> {
    const done = new Set(articles.map(a => a.source_event_id).filter(Boolean));
    const missing = events.filter(e => e.game_year === year && e.game_quarter === quarter && !done.has(e.id));
    const written = await Promise.all(missing.map(async (ev): Promise<PressArticle | null> => {
      try {
        const { data, error } = await supabase.functions.invoke("press-write", {
          body: {
            year,
            quarter,
            language,
            event: {
              category: ev.category,
              headline: ev.headline,
              body: ev.body,
              magnitude: ev.magnitude,
              affected_segments: ev.affected_segments,
              effect_kind: ev.applied_effects?.effect_kind ?? "neutral_news",
            },
          },
        });
        if (error || !data?.article) return null;
        const a = data.article as { headline: string; body: string };
        return {
          id: newId("press"), game_year: year, game_quarter: quarter,
          category: ev.category, headline: a.headline, body: a.body, source_event_id: ev.id,
        };
      } catch (err) {
        console.warn("[LivingWorld] press-write failed for event", ev.id, err);
        return null;
      }
    }));
    return written.filter((a): a is PressArticle => a !== null);
  }
}
