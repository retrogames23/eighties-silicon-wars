import { useMemo, useState } from "react";
import { AnnualMeeting } from "@/components/AnnualMeeting";
import { CompanySetup, type CompanySetupData } from "@/components/CompanySetup";
import { ComputerDevelopment } from "@/components/ComputerDevelopment";
import { DashboardAdvisor } from "@/components/DashboardAdvisor";
import { GameDashboard } from "@/components/GameDashboard";
import { GameEnd } from "@/components/GameEnd";
import { GameIntro } from "@/components/GameIntro";
import { Newspaper } from "@/components/Newspaper";
import { QuarterResults } from "@/components/QuarterResults";
import { SaveGameManager } from "@/components/SaveGameManager";
import type { NewsEvent } from "@/data/NewsEvents";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useCompanyActions } from "@/hooks/useCompanyActions";
import { useLoadGame } from "@/hooks/useLoadGame";
import { useQuarterTurn, type PlayedQuarter } from "@/hooks/useQuarterTurn";
import type { GoalResult } from "@/lib/game/Investors";
import type { MarketReport } from "@/lib/game/MarketReport";
import { createNewGame, type GameState } from "@/lib/game/NewGame";
import type { ReadinessTab } from "@/lib/game/TurnReadiness";
import type { GameEndCondition } from "@/lib/game/types";
import { LivingWorldService } from "@/services/LivingWorldService";
import { mergePress } from "@/services/QuarterNews";
import { StaffService } from "@/services/StaffService";
import type { ComputerModel } from "@/types/ComputerModel";
import { HardwareManager } from "@/utils/HardwareManager";

type GameScreen = "intro" | "company-setup" | "dashboard" | "development" | "quarter-results" | "game-end";

interface Paper {
  quarter: number;
  year: number;
  newsEvents: NewsEvent[];
  marketData: MarketReport | null;
}

/** Hält die laufende Partie und entscheidet, welcher Bildschirm zu sehen ist. */
const Index = () => {
  const user = useAuthUser();
  const [gameState, setGameState] = useState<GameState>(() => createNewGame());
  const [screen, setScreen] = useState<GameScreen>("intro");
  const [played, setPlayed] = useState<PlayedQuarter | null>(null);
  const [gameEnd, setGameEnd] = useState<GameEndCondition | null>(null);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [annualMeeting, setAnnualMeeting] = useState<{ year: number; results: GoalResult[] } | null>(null);
  const [showSaveManager, setShowSaveManager] = useState(false);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [focusTab, setFocusTab] = useState<string | null>(null);
  const [startFamily, setStartFamily] = useState<string | undefined>();

  const staff = useMemo(() => StaffService.aggregate(gameState.staff), [gameState.staff]);
  // Modelle speichern nur Bauteil-Namen; eigene Chips müssen darüber auffindbar sein.
  HardwareManager.setCustomChips(gameState.customChips);

  const actions = useCompanyActions(gameState, setGameState);
  const turn = useQuarterTurn({
    gameState, setGameState, user, staff,
    openAdvisor: () => setAdvisorOpen(true),
    onPlayed: (quarter, end) => {
      if (end) setGameEnd(end);
      if (quarter) setPlayed(quarter);
      setScreen(quarter ? "quarter-results" : "game-end");
    },
  });

  /** Beginnt eine andere Partie: Alles außerhalb des Spielstands gehört noch zur vorigen. */
  const openGame = (state: GameState, next: GameScreen) => {
    setGameEnd(null);
    setPlayed(null);
    setPaper(null);
    setAnnualMeeting(null);
    turn.reset();
    setGameState(state);
    setScreen(next);
    setShowSaveManager(false);
  };

  const { loadGame, continueGame } = useLoadGame(user, state => openGame(state, "dashboard"));

  const handleCompanySetup = ({ difficulty, name, logo }: CompanySetupData) =>
    openGame(createNewGame(difficulty, { name, logo }), "dashboard");

  const handleDevelopNewModel = (family?: string) => {
    setStartFamily(family);
    setScreen("development");
  };

  const handleModelComplete = (model: ComputerModel) => {
    actions.addModel(model);
    setScreen("dashboard");
  };

  const handleNavigateTab = (tab: ReadinessTab) => {
    setFocusTab(tab);
    window.setTimeout(() => setFocusTab(null), 100);
  };

  /** Fehlende Artikel lassen angemeldete Spieler jetzt schreiben; ohne sie erscheint die Zeitung trotzdem. */
  const openNewspaper = async ({ year, quarter, newsEvents, marketData }: PlayedQuarter) => {
    let news = newsEvents;
    const known = gameState.pressArticles ?? [];
    try {
      const written = user
        ? await LivingWorldService.writeMissingPress(gameState.worldEvents ?? [], known, year, quarter)
        : [];
      if (written.length > 0) {
        setGameState(prev => ({ ...prev, pressArticles: [...(prev.pressArticles ?? []), ...written] }));
      }
      news = mergePress(newsEvents, [...written, ...known], year, quarter);
    } catch (e) {
      console.warn("Failed to fetch AI press articles", e);
    }
    setPaper({ quarter, year, newsEvents: news, marketData });
  };

  const handleContinueFromResults = async () => {
    if (gameEnd) {
      setPlayed(null);
      setScreen("game-end");
      return;
    }
    if (played?.newsEvents && played.marketData) await openNewspaper(played);
    // Jahreshauptversammlung am Jahresende.
    if (played?.quarter === 4) setAnnualMeeting({ year: played.year, results: played.results.investorGoals ?? [] });
    setScreen("dashboard");
    setPlayed(null);
  };

  const renderScreen = () => {
    switch (screen) {
      case "intro":
        return (
          <GameIntro
            onComplete={() => setScreen("company-setup")}
            user={user}
            onContinueGame={continueGame}
            onOpenLoadManager={() => setShowSaveManager(true)}
          />
        );

      case "company-setup":
        return <CompanySetup onSetupComplete={handleCompanySetup} />;

      case "dashboard":
        return (
          <GameDashboard
            user={user}
            gameState={gameState}
            onNextTurn={turn.start}
            onBudgetChange={actions.setBudget}
            onDevelopNewModel={handleDevelopNewModel}
            onDiscontinueModel={actions.discontinueModel}
            onPriceChange={actions.setPrice}
            onProductionChange={actions.setProduction}
            onClearStock={actions.clearStock}
            onOperations={setGameState}
            onOpenSaveManager={() => setShowSaveManager(true)}
            onStaffChange={actions.setStaff}
            onLoanTaken={actions.takeLoan}
            isProcessingTurn={turn.isProcessing}
            focusTab={focusTab}
            researchStaff={staff.byRole?.researcher ?? 0}
            onStartMegaProject={actions.startMegaProject}
            onCancelMegaProject={actions.cancelMegaProject}
          />
        );

      case "development":
        return (
          <ComputerDevelopment
            onBack={() => setScreen("dashboard")}
            onModelComplete={handleModelComplete}
            currentYear={gameState.year}
            currentQuarter={gameState.quarter}
            customChips={gameState.customChips || []}
            models={gameState.models}
            owners={gameState.owners}
            startFamily={startFamily}
            cash={gameState.company.cash}
          />
        );

      case "quarter-results":
        return played && (
          <QuarterResults
            quarter={played.quarter}
            year={played.year}
            results={played.results}
            aiEvents={played.activeEvents}
            upcomingEvents={played.upcomingEvents}
            forecast={played.forecast}
            isFinal={!!gameEnd}
            onContinue={handleContinueFromResults}
          />
        );

      case "game-end":
        return gameEnd && (
          <GameEnd
            gameEndCondition={gameEnd}
            gameState={gameState}
            competitors={gameState.competitors}
            onRestart={() => openGame(createNewGame(), "intro")}
          />
        );
    }
  };

  return (
    <>
      {renderScreen()}
      {/* Während der Berechnung nichts verändern lassen — es ginge beim Übernehmen verloren. */}
      {turn.isProcessing && <div className="fixed inset-0 z-[60] cursor-wait" aria-hidden="true" />}

      <Newspaper
        isOpen={paper !== null}
        onClose={() => setPaper(null)}
        quarter={paper?.quarter ?? 1}
        year={paper?.year ?? 1983}
        newsEvents={paper?.newsEvents ?? []}
        marketData={paper?.marketData ?? null}
      />

      <SaveGameManager
        gameState={gameState}
        onLoadGame={loadGame}
        isOpen={showSaveManager}
        onClose={() => setShowSaveManager(false)}
        user={user}
      />

      {annualMeeting && (
        <AnnualMeeting onClose={() => setAnnualMeeting(null)} year={annualMeeting.year} results={annualMeeting.results} gameState={gameState} />
      )}

      {screen === "dashboard" && (
        <DashboardAdvisor
          gameState={gameState}
          staff={staff}
          readiness={turn.readiness}
          checklistOpen={turn.checklistOpen}
          onCloseChecklist={turn.closeChecklist}
          onProceedAnyway={turn.proceedAnyway}
          onNavigateTab={handleNavigateTab}
          chatOpen={advisorOpen}
          onCloseChat={() => setAdvisorOpen(false)}
        />
      )}
    </>
  );
};

export default Index;
