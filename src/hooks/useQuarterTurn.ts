import { useCallback, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import { dismissToasts, toast } from "@/hooks/use-toast";
import type { Change } from "@/hooks/useTimeline";
import { GameMechanics } from "@/lib/game";
import { advanceGame } from "@/lib/game/AdvanceGame";
import { recordQuarter } from "@/lib/game/Chronicle";
import { forecastQuarter, type Forecast } from "@/lib/game/Forecast";
import type { GameState } from "@/lib/game/NewGame";
import type { PressArticle } from "@/lib/game/Playthrough";
import { turnNotes, type TurnNote } from "@/lib/game/ReportStory";
import { analyzeSales } from "@/lib/game/SalesAnalysis";
import { evaluateTurnReadiness, type ReadinessIssue } from "@/lib/game/TurnReadiness";
import type { Competitor, GameEndCondition, QuarterTurnResult } from "@/lib/game/types";
import { sfx } from "@/lib/sfx";
import { LivingWorldService, type AiWorldEvent } from "@/services/LivingWorldService";
import { mergePress } from "@/services/QuarterNews";
import { RivalPressService } from "@/services/RivalPressService";
import { AUTOSAVE_SLOT, storeGame } from "@/services/SaveGames";
import type { StaffAggregate } from "@/services/StaffService";

/** Alles, was der Bericht über ein gespieltes Quartal zeigt. */
export interface PlayedQuarter {
  quarter: number;
  year: number;
  results: QuarterTurnResult["quarterResults"];
  notes: TurnNote[];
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
  /** Nachgelieferte Meldungen; kein Zug des Spielers. */
  amend: (change: Change) => void;
  user: User | null;
  staff: StaffAggregate;
  /** Ohne Bericht, wenn der Stand schon nach dem Ende der Partie lag. */
  onPlayed: (report: boolean, end: GameEndCondition | null) => void;
}

/** Länger wartet niemand auf die Redaktion. */
const PRESS_LIMIT_MS = 25_000;

/** Rundenwechsel: prüfen, abrechnen, berichten, speichern. */
export function useQuarterTurn({ gameState, commit, amend, user, staff, onPlayed }: Options) {
  const { t, i18n } = useTranslation(["toast", "ui", "game"]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [played, setPlayed] = useState<PlayedQuarter | null>(null);
  /** Die KI schreibt noch. Der Bericht ist schon zu lesen, die nächste Runde wartet darauf. */
  const [writing, setWriting] = useState(false);
  /** Was die Runde aufhält; das Blatt dazu steht offen, solange die Liste nicht leer ist. */
  const [issues, setIssues] = useState<ReadinessIssue[]>([]);
  /** Zu welcher Runde die Redaktion schreibt. Nach einer neuen Partie kommt ihre Post nicht mehr an. */
  const edition = useRef(0);

  /** Gespeichert wird der Reihe nach, sonst überschriebe ein älterer Stand den neueren. */
  const saving = useRef<Promise<void>>(Promise.resolve());

  /** Nach jeder Runde im eigenen Platz; das Spiel wartet nicht darauf. */
  const autosave = (userId: string, state: GameState) => { saving.current = saving.current.then(() => store(userId, state)); };
  const store = async (userId: string, state: GameState) => {
    try {
      await storeGame(userId, AUTOSAVE_SLOT, state.company.name, state);
    } catch (err) {
      console.error("[Autosave] failed", err);
      toast({ title: t("toast:saveGame.autosaveErrorTitle"), description: t("toast:saveGame.autosaveErrorDesc"), variant: "destructive" });
    }
  };

  /** Ereignisse und Artikel der KI. Sie wirken erst ab dem nächsten Quartal; was die Rivalen tun, ist schon entschieden. */
  const write = async (year: number, quarter: number, known: AiWorldEvent[], rivals: Competitor[]) => {
    const [events, rivalPress] = await Promise.all([
      LivingWorldService.generateQuarterEvents({ year, quarter, known, language: i18n.language }),
      RivalPressService.write(rivals, t, i18n.language, true),
    ]);
    return { events, press: [...await LivingWorldService.writeMissingPress(events, [], year, quarter, i18n.language), ...rivalPress] };
  };

  /** Liefert Ereignisse und Zeitung nach. */
  const finishEdition = async (userId: string, before: GameState, result: QuarterTurnResult, after: GameState) => {
    const { year, quarter } = before;
    const mine = ++edition.current;
    setWriting(true);
    autosave(userId, after);
    const late = await Promise.race([
      write(year, quarter, before.worldEvents ?? [], result.updatedCompetitors).catch(() => null),
      new Promise<null>(resolve => setTimeout(() => resolve(null), PRESS_LIMIT_MS)),
    ]);
    // Kam nichts, stehen wenigstens die festen Texte über die Rivalen in der Zeitung.
    const { events, press } = late ?? { events: [], press: await RivalPressService.write(result.updatedCompetitors, t, i18n.language, false) };
    if (edition.current !== mine) return;
    setWriting(false);
    const add: Change = g => ({ ...g, worldEvents: [...(g.worldEvents ?? []), ...events], pressArticles: [...(g.pressArticles ?? []), ...press] });
    amend(add);
    setPlayed(p => p && { ...p, upcomingEvents: events, newsEvents: mergePress(result.newsEvents, press, year, quarter) });
    autosave(userId, add(after));
  };

  const playQuarter = async () => {
    const forecast = await forecastQuarter(gameState);
    const result = await GameMechanics.processQuarterTurn(gameState, gameState.competitors);
    const end = result.gameEndCondition?.isGameEnded ? result.gameEndCondition : null;

    // Spielstand von nach dem Ende geladen: direkt zur Schlusswertung.
    if (!result.quarterResults) {
      commit(prev => ({ ...prev, competitors: result.updatedCompetitors }));
      onPlayed(false, end);
      return;
    }

    const { year, quarter } = gameState;
    const salesAnalysis = analyzeSales(gameState, result);
    const chronicle = recordQuarter(gameState, result, salesAnalysis);
    const online = !!user && !end;
    const press: PressArticle[] = online ? [] : await RivalPressService.write(result.updatedCompetitors, t, i18n.language, false);
    const next = advanceGame(gameState, result, { salesAnalysis, chronicle, events: [], press });
    commit(() => next);
    setPlayed({
      quarter, year, forecast,
      results: { ...result.quarterResults, salesAnalysis },
      notes: turnNotes(gameState, result, chronicle),
      newsEvents: mergePress(result.newsEvents, press, year, quarter),
      marketData: result.marketData,
      activeEvents: result.quarterResults.activeWorldEvents ?? [],
      upcomingEvents: [],
    });
    onPlayed(true, end);
    if (!online) return;

    // Nicht darauf warten: Der Bericht ist schon zu lesen und zu bedienen.
    void finishEdition(user.id, gameState, result, next);
  };

  const run = async () => {
    setIsProcessing(true);
    dismissToasts();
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

  const dismissIssues = useCallback(() => setIssues([]), []);
  const closeReport = useCallback(() => setPlayed(null), []);

  /** Eine andere Partie beginnt. */
  const reset = () => {
    edition.current++;
    setWriting(false);
    setPlayed(null);
    setIssues([]);
  };

  /** Klick auf „Nächste Runde“: erst prüfen, dann abrechnen. */
  const start = async () => {
    if (isProcessing || writing) return;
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

  /** „Trotzdem beenden“. */
  const proceedAnyway = async () => {
    setIssues([]);
    await run();
  };

  return { isProcessing, writing, played, closeReport, issues, dismissIssues, start, proceedAnyway, reset };
}
