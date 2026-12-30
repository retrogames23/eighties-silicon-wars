/**
 * RivalPressService — Zeitungsmeldungen über die Rivalen.
 *
 * Die Rivalen haben längst nach Regeln entschieden (RivalTurn.ts). Die KI darf
 * diese Entscheidungen nur nacherzählen; ihre Antwort ändert keine Zahl. Ist sie
 * nicht erreichbar, erscheinen dieselben Meldungen als feste Texte.
 */

import type { TFunction } from "i18next";
import { supabase } from "@/integrations/supabase/client";
import type { Competitor } from "@/lib/game/GameMechanics";
import type { PressArticle } from "@/lib/game/Playthrough";
import { article, describeMove, newsworthyMoves } from "@/lib/game/RivalNews";

interface Story {
  firm: string;
  headline: string;
  body: string;
}

const isStory = (s: unknown): s is Story => {
  const x = s as Partial<Story> | null;
  return typeof x?.firm === "string"
    && typeof x.headline === "string" && x.headline.trim().length > 0 && x.headline.length <= 160
    && typeof x.body === "string" && x.body.trim().length > 0 && x.body.length <= 600;
};

export const RivalPressService = {
  async write(rivals: Competitor[], t: TFunction, language: string, useAi: boolean): Promise<PressArticle[]> {
    const items = newsworthyMoves(rivals).map(({ firm, move }) => ({ firm, move, text: describeMove(move, t, language) }));
    if (items.length === 0) return [];
    const stories = useAi ? await this.narrate(items.map(({ firm, move, text }) => ({
      firm: firm.id, name: firm.name, character: t(`ui:competitors.characters.${firm.id}`),
      fact: text.what, reason: text.why, year: move.year, quarter: move.quarter,
    })), language) : new Map<string, Story>();
    return items.map(({ firm, move, text }) => {
      const story = stories.get(firm.id);
      return story
        ? article(move, story.headline, story.body)
        : article(move, `${firm.name}: ${text.what}`, `${text.why} ${t('ui:competitors.portrait', {
          firm: firm.name, character: t(`ui:competitors.characters.${firm.id}`),
        })}`);
    });
  },

  async narrate(moves: object[], language: string): Promise<Map<string, Story>> {
    try {
      const { data, error } = await supabase.functions.invoke("competitor-turn", { body: { moves, language } });
      if (error) throw error;
      const stories = (data as { stories?: unknown[] } | null)?.stories;
      return new Map((Array.isArray(stories) ? stories : []).filter(isStory).map(s => [s.firm, s]));
    } catch (err) {
      console.warn("[RivalPress] Feste Texte statt KI:", err);
      return new Map();
    }
  },
};
