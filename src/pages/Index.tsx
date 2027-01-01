import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CompanyStatus } from "@/components/frame/CompanyStatus";
import { GameMenu } from "@/components/frame/GameMenu";
import { TopBar } from "@/components/frame/TopBar";
import { CompanySetup, type CompanySetupData } from "@/components/CompanySetup";
import { ComputerDevelopment, type Draft } from "@/components/ComputerDevelopment";
import { GameDashboard, type DashboardTab } from "@/components/GameDashboard";
import { GameEnd } from "@/components/GameEnd";
import { GameIntro } from "@/components/GameIntro";
import { QuarterReport } from "@/components/report/QuarterReport";
import { SaveGameManager } from "@/components/SaveGameManager";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useBackLayer } from "@/hooks/useBackLayer";
import { useGuide } from "@/hooks/useGuide";
import { useLoadGame } from "@/hooks/useLoadGame";
import { useLocalGame } from "@/hooks/useLocalGame";
import { useQuarterTurn } from "@/hooks/useQuarterTurn";
import { useTimeline } from "@/hooks/useTimeline";
import { withModel } from "@/lib/game/Desk";
import { guideStep } from "@/lib/game/Guide";
import { goalOffers } from "@/lib/game/PriceGoals";
import { knownChips, partsShelf } from "@/lib/game/Pacts";
import { marketView } from "@/lib/game/MarketView";
import { createNewGame, type GameState } from "@/lib/game/NewGame";
import type { GameEndCondition } from "@/lib/game/types";
import { readLocalGame, writeLocalGame } from "@/services/LocalGame";
import { StaffService } from "@/services/StaffService";
import type { ComputerModel } from "@/types/ComputerModel";
import { HardwareManager } from "@/utils/HardwareManager";

type GameScreen = "intro" | "company-setup" | "dashboard" | "development" | "quarter-results" | "game-end";

/** Hält die laufende Partie und entscheidet, welcher Bildschirm zu sehen ist. */
const Index = () => {
  const { t } = useTranslation("toast");
  const user = useAuthUser();
  const timeline = useTimeline(createNewGame);
  const { gameState } = timeline;
  const [screen, setScreen] = useState<GameScreen>("intro");
  const [gameEnd, setGameEnd] = useState<GameEndCondition | null>(null);
  const [showSaveManager, setShowSaveManager] = useState(false);
  const guide = useGuide();
  const [tab, setTab] = useState<DashboardTab>("account");
  const [startFamily, setStartFamily] = useState<string | undefined>();
  const [draft, setDraft] = useState<Draft | null>(null);
  /** Der Entwurf des letzten Auftrags: Wer den zurücknimmt, findet ihn in der Werkstatt wieder. */
  const [ordered, setOrdered] = useState<{ id: string; draft: Draft | null } | null>(null);

  const staff = useMemo(() => StaffService.aggregate(gameState.staff), [gameState.staff]);
  // Modelle speichern nur Bauteil-Namen; eigene Chips müssen darüber auffindbar sein.
  HardwareManager.setCustomChips(knownChips(gameState));

  const offersOn = useCallback((device: Parameters<typeof goalOffers>[1]) => goalOffers(gameState, device), [gameState]);
  const market = useMemo(() => screen === "development" ? marketView(gameState) : null, [screen, gameState]);

  // Erst die Schlusswertung beendet die Partie: Wer im letzten Bericht neu lädt, kommt noch zu ihr.
  const playing = screen === "dashboard" || screen === "development" || screen === "quarter-results";
  useLocalGame(gameState, playing ? "running" : screen === "game-end" ? "over" : "none", user?.id ?? null);
  const localGame = useMemo(() => playing ? null : readLocalGame(user?.id ?? null), [playing, user]);

  // Jeder Bildschirm beginnt oben; sonst übernimmt er die Scrollposition des vorigen.
  useEffect(() => { void window.scrollTo(0, 0); }, [screen]);

  const turn = useQuarterTurn({
    gameState, user, staff, commit: timeline.commit, amend: timeline.amend,
    onPlayed: (report, end) => {
      if (end) setGameEnd(end);
      setTab("account");
      setScreen(report ? "quarter-results" : "game-end");
    },
  });

  /** Beginnt eine andere Partie: Alles außerhalb des Spielstands gehört noch zur vorigen. */
  const openGame = (state: GameState, next: GameScreen) => {
    setGameEnd(null);
    turn.reset();
    setTab("account");
    setDraft(null);
    setOrdered(null);
    timeline.open(state);
    setScreen(next);
    setShowSaveManager(false);
  };

  const { loadGame, continueGame } = useLoadGame(user, localGame, state => openGame(state, "dashboard"));

  const handleCompanySetup = ({ difficulty, name, logo }: CompanySetupData) =>
    openGame(createNewGame(difficulty, { name, logo }), "dashboard");

  const handleDevelopNewModel = (family?: string) => {
    setStartFamily(family);
    if (ordered && !gameState.models.some(m => m.id === ordered.id)) setDraft(ordered.draft);
    setOrdered(null);
    setScreen("development");
  };

  const handleModelComplete = (model: ComputerModel) => {
    timeline.decide(
      { key: `model:${model.id}`, text: "model", params: { name: model.name } }, g => withModel(g, model),
      t("model.startedDesc", { name: model.name, count: model.developmentTime }),
    );
    setOrdered({ id: model.id, draft });
    setDraft(null);
    setScreen("dashboard");
  };

  const closeReport = () => {
    setScreen(gameEnd ? "game-end" : "dashboard");
    turn.closeReport();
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
  useBackLayer(screen === "quarter-results", closeReport);
  useBackLayer(showSaveManager, () => setShowSaveManager(false));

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
            timeline={timeline}
            busy={turn.isProcessing}
            writing={turn.writing}
            issues={turn.issues}
            onDismissIssues={turn.dismissIssues}
            onProceedAnyway={() => void turn.proceedAnyway()}
            guided={guide.shown}
            onHideGuide={() => guide.show(false)}
            onNextTurn={() => void turn.start()}
            onOpenWorkshop={handleDevelopNewModel}
            tab={tab}
            onTabChange={setTab}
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
            shelf={partsShelf(gameState)}
            market={market!}
            offersOn={offersOn}
            brandImage={gameState.company.brandImage}
            order={gameState.bigOrders?.offer}
            models={gameState.models}
            owners={gameState.owners}
            startFamily={startFamily}
            cash={gameState.company.cash}
          />
        );

      case "quarter-results":
        return turn.played && (
          <QuarterReport played={turn.played} gameState={gameState} writing={turn.writing} isFinal={!!gameEnd} onDone={closeReport} />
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
      <TopBar foot={screen === "intro"} desk={screen === "dashboard"}>
        {playing && <CompanyStatus gameState={gameState} />}
        {screen === "dashboard" && (
          <GameMenu
            user={user} difficulty={gameState.difficulty} onOpenSaves={() => setShowSaveManager(true)} onLeave={leaveGame}
            onShowGuide={!guide.shown && guideStep(gameState) ? () => { guide.show(true); setTab("account"); } : undefined}
          />
        )}
      </TopBar>
      {renderScreen()}
      {/* Während der Berechnung nichts verändern lassen — es ginge beim Übernehmen verloren. */}
      {turn.isProcessing && <div className="fixed inset-0 z-[60] cursor-wait" aria-hidden="true" />}

      <SaveGameManager
        gameState={gameState}
        onLoadGame={loadGame}
        isOpen={showSaveManager}
        onClose={() => setShowSaveManager(false)}
        user={user}
      />
    </>
  );
};

export default Index;
