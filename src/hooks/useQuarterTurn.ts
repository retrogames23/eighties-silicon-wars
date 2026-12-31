import { useState, type Dispatch, type SetStateAction } from "react";
import type { User } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import { noticeOutlook, noticeResults } from "@/hooks/turnNotices";
import { toast } from "@/hooks/use-toast";
import { GameMechanics } from "@/lib/game";
import { advanceGame } from "@/lib/game/AdvanceGame";
import { recordQuarter } from "@/lib/game/Chronicle";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { forecastQuarter, type Forecast } from "@/lib/game/Forecast";
import { upcomingThreats } from "@/lib/game/LateGame";
import type { GameState } from "@/lib/game/NewGame";
import type { PressArticle } from "@/lib/game/Playthrough";
import { analyzeSales } from "@/lib/game/SalesAnalysis";
import { evaluateTurnReadiness, type TurnReadinessResult } from "@/lib/game/TurnReadiness";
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
  setGameState: Dispatch<SetStateAction<GameState>>;
  user: User | null;
  staff: StaffAggregate;
  openAdvisor: () => void;
  /** `played` fehlt, wenn der Stand schon nach dem Ende der Partie lag. */
  onPlayed: (played: PlayedQuarter | null, end: GameEndCondition | null) => void;
}

/** Rundenwechsel: Bereitschaftsprüfung, Abrechnung, Meldungen, automatisches Speichern. */
export function useQuarterTurn({ gameState, setGameState, user, staff, openAdvisor, onPlayed }: Options) {
  const { t, i18n } = useTranslation(["toast", "ui", "game"]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [readiness, setReadiness] = useState<TurnReadinessResult | null>(null);
  const [checklistOpen, setChecklistOpen] = useState(false);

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
      setGameState(prev => ({ ...prev, competitors: result.updatedCompetitors }));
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
    noticeOutlook(t, gameState, result, staff.headcount, openAdvisor);

    const salesAnalysis = analyzeSales(gameState, result);
    const chronicle = recordQuarter(gameState, result, salesAnalysis);
    const next = advanceGame(gameState, result, { salesAnalysis, chronicle, events, press });
    setGameState(next);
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

  const reset = () => {
    setReadiness(null);
    setChecklistOpen(false);
  };

  /** Klick auf „Nächste Runde“: erst Bereitschaftsprüfung, dann Rundenwechsel. */
  const start = async () => {
    if (isProcessing) return;
    const { budget } = gameState;
    const checked = evaluateTurnReadiness({
      year: gameState.year,
      quarter: gameState.quarter,
      budget,
      models: gameState.models ?? [],
      cash: gameState.company.cash,
      quarterlyOutflow:
        (budget.marketing ?? 0) + (budget.development ?? 0) + (budget.research ?? 0) + (budget.support ?? 0) + staff.totalSalary,
      headcount: staff.headcount,
      byRole: staff.byRole,
      threats: upcomingThreats(
        gameState.year, gameState.quarter, getDifficultyFromGameState(gameState).rivalsFightBack, gameState.priceWars ?? [],
      ),
      supportCoverage: gameState.lastSupportCoverage,
    });
    if (checked.hasIssues) {
      sfx.warning();
      setReadiness(checked);
      setChecklistOpen(true);
      return;
    }
    setReadiness(null);
    sfx.turn();
    await run();
  };

  /** „Trotzdem beenden“ in der Checkliste. */
  const proceedAnyway = async () => {
    reset();
    await run();
  };

  return { isProcessing, readiness, checklistOpen, start, proceedAnyway, closeChecklist: () => setChecklistOpen(false), reset };
}
