import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { AnnualMeeting } from "@/components/AnnualMeeting";
import { CompanyStatus } from "@/components/frame/CompanyStatus";
import { GameMenu } from "@/components/frame/GameMenu";
import { TopBar } from "@/components/frame/TopBar";
import { CompanySetup, type CompanySetupData } from "@/components/CompanySetup";
import { ComputerDevelopment, type Draft } from "@/components/ComputerDevelopment";
import { DashboardAdvisor } from "@/components/DashboardAdvisor";
import { GameDashboard, type DashboardTab } from "@/components/GameDashboard";
import { GameEnd } from "@/components/GameEnd";
import { GameIntro } from "@/components/GameIntro";
import { Newspaper } from "@/components/Newspaper";
import { QuarterResults } from "@/components/QuarterResults";
import { SaveGameManager } from "@/components/SaveGameManager";
import type { NewsEvent } from "@/data/NewsEvents";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useBackLayer } from "@/hooks/useBackLayer";
import { useCompanyActions } from "@/hooks/useCompanyActions";
import { useLoadGame } from "@/hooks/useLoadGame";
import { useLocalGame } from "@/hooks/useLocalGame";
import { useQuarterTurn, type PlayedQuarter } from "@/hooks/useQuarterTurn";
import type { GoalResult } from "@/lib/game/Investors";
import type { MarketReport } from "@/lib/game/MarketReport";
import { createNewGame, type GameState } from "@/lib/game/NewGame";
import type { ReadinessTab } from "@/lib/game/TurnReadiness";
import type { GameEndCondition } from "@/lib/game/types";
import { LivingWorldService } from "@/services/LivingWorldService";
import { readLocalGame, writeLocalGame } from "@/services/LocalGame";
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
  const [tab, setTab] = useState<DashboardTab>("account");
  const [startFamily, setStartFamily] = useState<string | undefined>();
  const [advisorSlot, setAdvisorSlot] = useState<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const staff = useMemo(() => StaffService.aggregate(gameState.staff), [gameState.staff]);
  // Modelle speichern nur Bauteil-Namen; eigene Chips müssen darüber auffindbar sein.
  HardwareManager.setCustomChips(gameState.customChips);

  // Erst die Schlusswertung beendet die Partie: Wer im letzten Bericht neu lädt, kommt noch zu ihr.
  const playing = screen === "dashboard" || screen === "development" || screen === "quarter-results";
  useLocalGame(gameState, playing ? "running" : screen === "game-end" ? "over" : "none", user?.id ?? null);
  const localGame = useMemo(() => playing ? null : readLocalGame(user?.id ?? null), [playing, user]);

  // Jeder Bildschirm beginnt oben; sonst übernimmt er die Scrollposition des vorigen.
  useEffect(() => { void window.scrollTo(0, 0); }, [screen]);

  const actions = useCompanyActions(gameState, setGameState);
  const turn = useQuarterTurn({
    gameState, setGameState, user, staff,
    openAdvisor: () => setAdvisorOpen(true),
    onPlayed: (quarter, end) => {
      if (end) setGameEnd(end);
      if (quarter) setPlayed(quarter);
      setTab("account");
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
    setTab("account");
    setDraft(null);
    setGameState(state);
    setScreen(next);
    setShowSaveManager(false);
  };

  const { loadGame, continueGame } = useLoadGame(user, localGame, state => openGame(state, "dashboard"));

  const handleCompanySetup = ({ difficulty, name, logo }: CompanySetupData) =>
    openGame(createNewGame(difficulty, { name, logo }), "dashboard");

  const handleDevelopNewModel = (family?: string) => {
    setStartFamily(family);
    setScreen("development");
  };

  const handleModelComplete = (model: ComputerModel) => {
    actions.addModel(model);
    setDraft(null);
    setScreen("dashboard");
  };

  /** Sprung aus der Checkliste. Die Budgets stehen im Reiter „Team“ unter den Bewerbungen. */
  const handleNavigateTab = (target: ReadinessTab) => {
    flushSync(() => setTab(target === "budgets" ? "management" : target));
    const budgets = target === "budgets" && document.getElementById("budgets");
    if (budgets) budgets.scrollIntoView();
    else window.scrollTo(0, 0);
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

  /** Zur Startseite. Sie liest den Stand aus dem Browser, also muss der letzte Handgriff schon dort stehen. */
  const leaveGame = () => {
    if (turn.isProcessing) return;
    writeLocalGame(gameState, user?.id ?? null);
    setScreen("intro");
  };

  // „Zurück“ führt von außen nach innen: Startseite, Firma, anderer Bereich oder Werkstatt, Fenster.
  useBackLayer(screen === "company-setup", () => setScreen("intro"));
  useBackLayer(playing, leaveGame);
  useBackLayer(playing && tab !== "account", () => setTab("account"));
  useBackLayer(screen === "development", () => setScreen("dashboard"));
  useBackLayer(screen === "quarter-results", () => void handleContinueFromResults());
  useBackLayer(paper !== null, () => setPaper(null));
  useBackLayer(annualMeeting !== null, () => setAnnualMeeting(null));
  useBackLayer(showSaveManager, () => setShowSaveManager(false));
  useBackLayer(advisorOpen, () => setAdvisorOpen(false));

  const renderScreen = () => {
    switch (screen) {
      case "intro":
        return (
          <GameIntro
            onComplete={() => setScreen("company-setup")}
            user={user}
            localGame={localGame?.state ?? null}
            onContinueGame={continueGame}
            onOpenLoadManager={() => setShowSaveManager(true)}
          />
        );

      case "company-setup":
        return (
          <CompanySetup
            onSetupComplete={handleCompanySetup}
            onBack={() => setScreen("intro")}
            runningCompany={localGame?.state.company.name}
          />
        );

      case "dashboard":
        return (
          <GameDashboard
            gameState={gameState}
            advisorSlot={setAdvisorSlot}
            onNextTurn={turn.start}
            onBudgetChange={actions.setBudget}
            onDevelopNewModel={handleDevelopNewModel}
            onDiscontinueModel={actions.discontinueModel}
            onPriceChange={actions.setPrice}
            onProductionChange={actions.setProduction}
            onClearStock={actions.clearStock}
            onOperations={setGameState}
            onStaffChange={actions.setStaff}
            onLoanTaken={actions.takeLoan}
            isProcessingTurn={turn.isProcessing}
            tab={tab}
            onTabChange={setTab}
            researchStaff={staff.byRole?.researcher ?? 0}
            onStartMegaProject={actions.startMegaProject}
            onCancelMegaProject={actions.cancelMegaProject}
          />
        );

      case "development":
        return (
          <ComputerDevelopment
            draft={draft}
            onDraft={setDraft}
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
      <TopBar>
        {playing && <CompanyStatus gameState={gameState} />}
        {screen === "dashboard" && (
          <GameMenu user={user} difficulty={gameState.difficulty} onOpenSaves={() => setShowSaveManager(true)} onLeave={leaveGame} />
        )}
      </TopBar>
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
          slot={advisorSlot}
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
