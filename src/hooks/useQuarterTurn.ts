import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import { noticeOutlook, noticeResults } from "@/hooks/turnNotices";
import { toast } from "@/hooks/use-toast";
import type { Change } from "@/hooks/useTimeline";
import { GameMechanics } from "@/lib/game";
import { advanceGame } from "@/lib/game/AdvanceGame";
import { recordQuarter } from "@/lib/game/Chronicle";
import { forecastQuarter, type Forecast } from "@/lib/game/Forecast";
import type { GameState } from "@/lib/game/NewGame";
import type { PressArticle } from "@/lib/game/Playthrough";
import { analyzeSales } from "@/lib/game/SalesAnalysis";
import { evaluateTurnReadiness, type ReadinessIssue } from "@/lib/game/TurnReadiness";
import type { GameEndCondition, QuarterTurnResult } from "@/lib/game/types";
import { sfx } from "@/lib/sfx";
import { LivingWorldService, type AiWorldEvent } from "@/services/LivingWorldService";
import { RivalPressService } from "@/services/RivalPressService";
import { AUTOSAVE_SLOT, storeGame } from "@/services/SaveGames";
import type { StaffAggregate } from "@/services/StaffService";

/** Alles, was Quartalsbericht und Zeitung über ein gespieltes Quartal zeigen. */
export interface PlayedQuarter {
  quarter: number;
  year: number;
  results: QuarterTurnResult["quarterResults"];
  newsEvents: QuarterTurnResult["newsEvents"];
  marketData: QuarterTurnResult["marketData"];
  activeEvents: AiWorldEvent[];
  upcomingEvents: AiWorldEvent[];
  forecast: Forecast | null;
}

interface Options {
  gameState: GameState;
  /** Mit dem Rundenwechsel steht fest, was entschieden wurde. */
  commit: (change: Change) => void;
  user: User | null;
  staff: StaffAggregate;
  openAdvisor: () => void;
  /** `played` fehlt, wenn der Stand schon nach dem Ende der Partie lag. */
  onPlayed: (played: PlayedQuarter | null, end: GameEndCondition | null) => void;
}

/** Rundenwechsel: Bereitschaftsprüfung, Abrechnung, Meldungen, automatisches Speichern. */
export function useQuarterTurn({ gameState, commit, user, staff, openAdvisor, onPlayed }: Options) {
  const { t, i18n } = useTranslation(["toast", "ui", "game"]);
  const [isProcessing, setIsProcessing] = useState(false);
  /** Was die Runde aufhält; die Liste steht offen, solange sie nicht leer ist. */
  const [issues, setIssues] = useState<ReadinessIssue[]>([]);

  /** Nach jeder Runde im eigenen Platz; das Spiel wartet nicht darauf. */
  const autosave = async (userId: string, state: GameState) => {
    try {
      await storeGame(userId, AUTOSAVE_SLOT, state.company.name, state);
    } catch (err) {
      console.error("[Autosave] failed", err);
      toast({ title: t("toast:saveGame.autosaveErrorTitle"), description: t("toast:saveGame.autosaveErrorDesc"), variant: "destructive" });
    }
  };

  const playQuarter = async () => {
    const forecast = await forecastQuarter(gameState);
    const result = await GameMechanics.processQuarterTurn(gameState, gameState.competitors);
    const end = result.gameEndCondition?.isGameEnded ? result.gameEndCondition : null;

    // Spielstand von nach dem Ende geladen: direkt zur Schlusswertung.
    if (!result.quarterResults) {
      commit(prev => ({ ...prev, competitors: result.updatedCompetitors }));
      onPlayed(null, end);
      return;
    }
    noticeResults(t, gameState, result);

    // KI-Welt (best effort): wirkt erst ab dem nächsten Quartal. Die Meldungen
    // über die Rivalen erzählen nur nach, was schon entschieden ist.
    const { year, quarter } = gameState;
    const [events, press]: [AiWorldEvent[], PressArticle[]] = end ? [[], []] : await Promise.all([
      user ? LivingWorldService.generateQuarterEvents({ year, quarter, known: gameState.worldEvents ?? [] }) : [],
      RivalPressService.write(result.updatedCompetitors, t, i18n.language, !!user),
    ]);
    noticeOutlook(t, gameState, result, openAdvisor);

    const salesAnalysis = analyzeSales(gameState, result);
    const chronicle = recordQuarter(gameState, result, salesAnalysis);
    const next = advanceGame(gameState, result, { salesAnalysis, chronicle, events, press });
    commit(() => next);
    if (user && !end) void autosave(user.id, next);

    onPlayed({
      quarter, year, forecast,
      results: { ...result.quarterResults, salesAnalysis },
      newsEvents: result.newsEvents,
      marketData: result.marketData,
      activeEvents: result.quarterResults.activeWorldEvents ?? [],
      upcomingEvents: events,
    }, end);
  };

  const run = async () => {
    setIsProcessing(true);
    try {
      await playQuarter();
    } catch (err) {
      console.error("[Turn] failed", err);
      toast({
        title: t("toast:turn.failedTitle"),
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const reset = () => setIssues([]);

  /** Klick auf „Nächste Runde“: erst prüfen, dann abrechnen. */
  const start = async () => {
    if (isProcessing) return;
    const { budget, company, models, year, quarter } = gameState;
    const found = evaluateTurnReadiness({
      year, quarter, models, cash: company.cash, headcount: staff.headcount,
      outflow: budget.marketing + budget.development + budget.research + budget.support + staff.totalSalary,
    });
    setIssues(found);
    if (found.length > 0) {
      sfx.warning();
      return;
    }
    sfx.turn();
    await run();
  };

  /** „Trotzdem beenden“ in der Checkliste. */
  const proceedAnyway = async () => {
    reset();
    await run();
  };

  return { isProcessing, issues, start, proceedAnyway, reset };
}
