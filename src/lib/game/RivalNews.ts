// ============================================================================
// RivalNews — macht aus den Entscheidungen der Rivalen Sätze.
//
// Eine Quelle für Anzeige und Zeitung: was passiert ist und warum.
// Reine Texte ohne Wirkung auf den Spielstand.
// ============================================================================

import type { TFunction } from "i18next";
import type { Competitor } from "@/lib/game/types";
import { newId, type PressArticle } from "@/lib/game/Playthrough";
import { PLAYER_ID } from "@/lib/game/Market";
import type { RivalMove, RivalMoveKind } from "@/lib/game/RivalTurn";
import { RIVALS } from "@/lib/game/CompetitorAI";
import { formatCurrency } from "@/lib/formatters";

const dollars = (n: number | undefined, language: string) =>
  n === undefined ? "" : formatCurrency(n, language);

export interface MoveText {
  what: string;
  why: string;
}

/** Was die Firma tut und warum, in der Sprache der Oberfläche. */
export function describeMove(move: RivalMove, t: TFunction, language: string): MoveText {
  const other = move.other === PLAYER_ID ? "player" : move.other ? "rival" : "unknown";
  const otherName = RIVALS.find(r => r.id === move.other)?.name;
  return {
    what: t(`ui:competitors.moves.${move.kind}`, {
      ...(move.project && { project: t(`lategame:projects.${move.project}.name`) }),
      model: move.model, from: dollars(move.from, language), to: dollars(move.to, language),
    }),
    why: move.reason === "lost_customers" || move.reason === "copied"
      ? t(`ui:competitors.reasons.${move.reason}.${other}`, { other: otherName })
      : t(`ui:competitors.reasons.${move.reason}`),
  };
}

const NEWSWORTHY: RivalMoveKind[] = ["bankrupt", "new_model", "layoffs", "clearance_sale", "price_cut", "new_project", "new_line", "marketing_push", "price_hike"];

export interface NewsItem {
  firm: Competitor;
  move: RivalMove;
}

/** Die wichtigsten Meldungen eines Quartals, höchstens eine je Firma. */
export function newsworthyMoves(rivals: Competitor[], max = 4): NewsItem[] {
  return rivals
    .flatMap(firm => {
      const move = [...(firm.moves ?? [])].sort((a, b) => NEWSWORTHY.indexOf(a.kind) - NEWSWORTHY.indexOf(b.kind))[0];
      return move ? [{ firm, move }] : [];
    })
    .sort((a, b) => NEWSWORTHY.indexOf(a.move.kind) - NEWSWORTHY.indexOf(b.move.kind)
      || b.firm.marketShare - a.firm.marketShare)
    .slice(0, max);
}

export const article = (move: RivalMove, headline: string, body: string): PressArticle => ({
  id: newId("press"), game_year: move.year, game_quarter: move.quarter, category: "competitor", headline, body,
});
