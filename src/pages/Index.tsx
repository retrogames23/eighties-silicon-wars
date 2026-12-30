import { useState, useEffect, useMemo, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { generateSeedSalt, registerLoad, SAVE_SCUM_REPUTATION_PENALTY, SAVE_SCUM_THRESHOLD } from '@/lib/game/AntiExploit';
import { ComputerModel } from '@/types/ComputerModel';
import { GameIntro } from "@/components/GameIntro";
import { LanguageSelection } from "@/components/LanguageSelection";
import { CompanySetup, CompanySetupData } from "@/components/CompanySetup";
import { GameDashboard } from "@/components/GameDashboard";
import { ComputerDevelopment } from "@/components/ComputerDevelopment";
import { QuarterResults } from "@/components/QuarterResults";
import { GameEnd } from "@/components/GameEnd";
import { MusicToggle } from "@/components/MusicToggle";
import { HardwareAnnouncement } from "@/components/HardwareAnnouncement";
import { Newspaper } from "@/components/Newspaper";
import { AdvisorChat } from "@/components/AdvisorChat";
import { AdvisorCompanion } from "@/components/AdvisorCompanion";
import { Button } from "@/components/ui/button";
import { MessagesSquare } from "lucide-react";
import { SaveGameManager } from "@/components/SaveGameManager";
import { type GameEndCondition, GameMechanics } from "@/lib/game";
import { createNewGame, type GameState } from "@/lib/game/NewGame";
import { isLegacySave, recentPress, tickWorldEvents, withUniqueModelIds, type PressArticle } from "@/lib/game/Playthrough";
import type { Budget } from "@/lib/game/BudgetRules";
import { importLegacyPlaythrough } from "@/services/LegacyAccountImport";
import { HardwareManager } from "@/utils/HardwareManager";
import { LivingWorldService, type AiWorldEvent } from "@/services/LivingWorldService";
import { forecastQuarter } from "@/lib/game/Forecast";
import { analyzeSales } from "@/lib/game/SalesAnalysis";
import { withPrice } from "@/lib/game/ModelFactory";
import { clearStock, discontinue, withProduction } from "@/lib/game/Production";
import { playerValue, valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID } from "@/lib/game/Market";
import { RivalPressService } from "@/services/RivalPressService";
import i18n from "@/lib/i18n";
import { StaffService } from "@/services/StaffService";
import { AnnualMeeting } from "@/components/AnnualMeeting";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { evaluateTurnReadiness, type ReadinessTab, type TurnReadinessResult } from "@/lib/game/TurnReadiness";
import { useLanguage } from "@/contexts/LanguageContext";
import { upcomingThreats, type MegaProjectId } from "@/lib/game/LateGame";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { sfx } from "@/lib/sfx";

interface Company {
  id: string;
  name: string;
  description: string;
  startingCash: number;
  speciality: string;
  icon: React.ReactNode;
}

type GameScreen = 'intro' | 'company-setup' | 'dashboard' | 'development' | 'quarter-results' | 'game-end';

const Index = () => {
  const { toast } = useToast();
  const { t } = useLanguage();
  const { t: tt } = useTranslation(['toast', 'ui']);
  const [isProcessingTurn, setIsProcessingTurn] = useState(false);
  const [turnReadiness, setTurnReadiness] = useState<TurnReadinessResult | null>(null);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [focusTab, setFocusTab] = useState<string | null>(null);
  
  // Debug logging
  console.log("Index component is rendering");
  console.log("useLanguage hook result:", { t: typeof t });
  
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [currentScreen, setCurrentScreen] = useState<GameScreen>('intro');
  const [quarterResults, setQuarterResults] = useState<any>(null);
  const [gameEndCondition, setGameEndCondition] = useState<GameEndCondition | null>(null);
  const [showSaveManager, setShowSaveManager] = useState(false);
  
  // Hardware announcement state
  const [hardwareAnnouncement, setHardwareAnnouncement] = useState<{
    isOpen: boolean;
    newHardware: any[];
  }>({ isOpen: false, newHardware: [] });
  
  // Track announced hardware to avoid duplicates
  const [announcedHardware, setAnnouncedHardware] = useState<string[]>([]);
  
  // Newspaper state
  const [newspaper, setNewspaper] = useState<{
    isOpen: boolean;
    quarter: number;
    year: number;
    newsEvents: any[];
    marketData: any;
  }>({ isOpen: false, quarter: 1, year: 1983, newsEvents: [], marketData: null });
  
  const [advisorOpen, setAdvisorOpen] = useState(false);

  // Jahreshauptversammlung
  const [annualMeeting, setAnnualMeeting] = useState<{
    isOpen: boolean;
    year: number;
    yearRevenue: number;
    cash: number;
    reputation: number;
    marketShare: number;
    modelsReleased: number;
  } | null>(null);

  // Akkumuliert Jahresumsatz für die Jahreshauptversammlung
  const yearRevenueRef = useRef({ year: 1983, total: 0, modelsReleased: 0 });

  const [gameState, setGameState] = useState<GameState>(() => createNewGame());
  const staffAgg = useMemo(() => StaffService.aggregate(gameState.staff), [gameState.staff]);
  // Modelle speichern nur Bauteil-Namen; eigene Chips müssen darüber auffindbar sein.
  HardwareManager.setCustomChips(gameState.customChips);

  const handleIntroComplete = () => {
    setCurrentScreen('company-setup');
  };


  /** Alles, was außerhalb des Spielstands noch zur vorigen Partie gehört. */
  const resetSessionState = () => {
    setGameEndCondition(null);
    setQuarterResults(null);
    setTurnReadiness(null);
    setChecklistOpen(false);
    setAnnualMeeting(null);
    setNewspaper({ isOpen: false, quarter: 1, year: 1983, newsEvents: [], marketData: null });
    setHardwareAnnouncement({ isOpen: false, newHardware: [] });
    setAnnouncedHardware([]);
    yearRevenueRef.current = { year: 1983, total: 0, modelsReleased: 0 };
  };

  const handleCompanySetup = (setup: CompanySetupData) => {
    resetSessionState();
    setGameState(createNewGame(setup.difficulty, { name: setup.name, logo: setup.logo }));
    setCurrentScreen('dashboard');
  };

  const handleBudgetChange = (newBudget: Budget) => {
    setGameState(prev => ({
      ...prev,
      budget: newBudget
    }));
  };

  const [startFamily, setStartFamily] = useState<string | undefined>();
  const handleDevelopNewModel = (family?: string) => {
    setStartFamily(family);
    setCurrentScreen('development');
  };

  const handleModelComplete = (model: ComputerModel) => {
    setGameState(prev => ({
      ...prev,
      models: [...prev.models, model],
      company: {
        ...prev.company,
        cash: prev.company.cash - model.developmentCost
      }
    }));
    setCurrentScreen('dashboard');
    
    const isEn = (typeof navigator !== 'undefined' && localStorage.getItem('i18nextLng')?.startsWith('en')) ?? false;
    const q = model.developmentTime;
    toast({
      title: isEn ? "🔧 Development started" : "🔧 Entwicklung gestartet",
      description: isEn
        ? `${model.name} is now in development! Takes ${q} quarter${q > 1 ? 's' : ''}.`
        : `${model.name} wird entwickelt! Dauert ${q} Quartal${q > 1 ? 'e' : ''}.`
    });
  };

  const runTurn = async () => {
    setIsProcessingTurn(true);
    try {
      await executeNextTurn();
    } catch (err) {
      console.error('[Turn] failed', err);
      toast({
        title: tt('toast:turn.failedTitle'),
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setIsProcessingTurn(false);
    }
  };

  /** Klick auf "Nächste Runde": erst Bereitschaftsprüfung, dann Rundenwechsel. */
  const handleNextTurn = async () => {
    if (isProcessingTurn) return;
    const readiness = evaluateTurnReadiness({
      year: gameState.year,
      quarter: gameState.quarter,
      budget: gameState.budget,
      models: gameState.models ?? [],
      cash: gameState.company.cash,
      quarterlyOutflow:
        (gameState.budget.marketing ?? 0) + (gameState.budget.development ?? 0) +
        (gameState.budget.research ?? 0) + (gameState.budget.support ?? 0) + staffAgg.totalSalary,
      headcount: staffAgg.headcount,
      byRole: staffAgg.byRole,
      threats: upcomingThreats(
        gameState.year, gameState.quarter, getDifficultyFromGameState(gameState).rivalsFightBack, gameState.priceWars ?? [],
      ),
      supportCoverage: gameState.lastSupportCoverage,
    });

    if (readiness.hasIssues) {
      sfx.warning();
      setTurnReadiness(readiness);
      setChecklistOpen(true);
      return;
    }
    setTurnReadiness(null);
    sfx.turn();
    await runTurn();
  };

  const executeNextTurn = async () => {
    // Check for new hardware before processing turn
    const previousResearchBudget = gameState.budget.research;
    
    const forecast = await forecastQuarter(gameState);

    // Verarbeite das Quartal mit der neuen GameMechanics Logik (async)
    const result = await GameMechanics.processQuarterTurn(gameState, gameState.competitors);
    
    // Check for newly unlocked hardware
    const newHardware = GameMechanics.checkForNewHardware(
      previousResearchBudget,
      result.updatedGameState.budget.research,
      gameState.year,
      gameState.quarter,
      announcedHardware
    );
    
    // Spielstand von nach dem Ende geladen: direkt zur Schlusswertung.
    const gameEnded = !!result.gameEndCondition?.isGameEnded;
    if (gameEnded) setGameEndCondition(result.gameEndCondition!);
    if (!result.quarterResults) {
      setGameState(prev => ({ ...prev, competitors: result.updatedCompetitors }));
      setCurrentScreen('game-end');
      return;
    }

    // Notkredit gewährt? Spieler benachrichtigen.
    if (result.quarterResults?.emergencyLoanGranted) {
      const isEn = (typeof navigator !== 'undefined' && localStorage.getItem('i18nextLng')?.startsWith('en')) ?? false;
      toast({
        title: isEn ? "🆘 Emergency loan granted" : "🆘 Notkredit gewährt",
        description: isEn
          ? "The bank stepped in once. Next bankruptcy = game over."
          : "Die Bank greift einmalig ein. Beim nächsten Bankrott ist das Spiel vorbei.",
        variant: "destructive",
      });
    }

    // Custom Chip Benachrichtigung
    if (result.newCustomChip) {
      toast({
        title: "🎉 Custom Hardware entwickelt!",
        description: `${result.newCustomChip.name}: ${result.newCustomChip.description}`
      });
    }
    
    // Benachrichtigung für fertiggestellte Computer
    const newlyReleasedModels = result.updatedGameState.models.filter((model: any) => 
      model.status === 'released' && 
      gameState.models.find((oldModel: any) => oldModel.id === model.id)?.status === 'development'
    );
    
    newlyReleasedModels.forEach((model: any) => {
      toast({
        title: "🚀 Computer fertiggestellt!",
        description: `${model.name} ist jetzt verfügbar und geht in den Verkauf!`
      });
    });
    
    // Die Bank hat nach drei verpassten Raten den ganzen Kredit eingezogen.
    if (result.quarterResults.loanInfo?.called > 0) {
      toast({
        title: tt('toast:loan.calledTitle'),
        description: tt('toast:loan.calledDesc'),
        variant: 'destructive',
      });
    }

    // KI-Welt (best effort): wirkt erst ab dem nächsten Quartal. Die Meldungen
    // über die Rivalen erzählen nur nach, was schon entschieden ist.
    let aiEvents: AiWorldEvent[] = [];
    let newPress: PressArticle[] = [];
    if (!gameEnded) {
      const [events, press] = await Promise.all([
        !user ? [] : LivingWorldService.generateQuarterEvents({
          year: gameState.year, quarter: gameState.quarter, known: gameState.worldEvents ?? [],
        }),
        RivalPressService.write(result.updatedCompetitors, tt, i18n.language, !!user),
      ]);
      aiEvents = events;
      newPress = press;
    }

    const payroll = result.quarterResults?.expenses?.salaries ?? 0;
    if (payroll > 0 && staffAgg.headcount > 0) {
      const isEn = (typeof navigator !== 'undefined' && localStorage.getItem('i18nextLng')?.startsWith('en')) ?? false;
      toast({
        title: `💼 Payroll Q${gameState.quarter}/${gameState.year}`,
        description: isEn
          ? `$${Math.round(payroll).toLocaleString('en-US')} in salaries booked for ${staffAgg.headcount} employees.`
          : `${Math.round(payroll).toLocaleString("de-DE")} $ Gehälter für ${staffAgg.headcount} Mitarbeitende verbucht.`,
      });
    }

    // Jahresumsatz aufaddieren (für die Jahreshauptversammlung)
    const quarterRevenue = result.quarterResults?.totalRevenue ?? 0;
    const newlyReleasedCount = (result.updatedGameState.models ?? []).filter((model: any) =>
      model.status === 'released' &&
      gameState.models.find((oldModel: any) => oldModel.id === model.id)?.status === 'development'
    ).length;
    if (yearRevenueRef.current.year !== gameState.year) {
      yearRevenueRef.current = { year: gameState.year, total: 0, modelsReleased: 0 };
    }
    yearRevenueRef.current.total += quarterRevenue;
    yearRevenueRef.current.modelsReleased += newlyReleasedCount;

    // Proaktive Berater-Trigger (Phase 3c)
    const advisorIsEn = (typeof navigator !== 'undefined' && localStorage.getItem('i18nextLng')?.startsWith('en')) ?? false;
    const advisorLabel = advisorIsEn ? 'Advisors' : 'Berater';
    const advisorAlt = advisorIsEn ? 'Open advisors' : 'Berater öffnen';
    const nextCash = result.updatedGameState.company?.cash ?? gameState.company.cash;
    const monthlyBurn = (gameState.company.monthlyExpenses ?? 0) || 30000;
    const runwayMonths = monthlyBurn > 0 ? nextCash / monthlyBurn : Infinity;
    if (runwayMonths < 3 && runwayMonths > 0) {
      toast({
        title: advisorIsEn ? '💸 Margarete Vogel is knocking' : '💸 Margarete Vogel klopft an',
        description: advisorIsEn
          ? `Liquidity only lasts ~${runwayMonths.toFixed(1)} more months. A chat with the shareholders would be wise.`
          : `Liquidität reicht nur noch ~${runwayMonths.toFixed(1)} Monate. Ein Gespräch mit den Aktionärinnen wäre klug.`,
        action: (
          <ToastAction altText={advisorAlt} onClick={() => setAdvisorOpen(true)}>
            {advisorLabel}
          </ToastAction>
        ),
      });
    }
    {
      // Nur melden, wenn die Führung gerade verloren ging — nicht jedes Quartal erneut.
      const before = valueRanking(gameState, gameState.competitors ?? [])[0];
      const top = valueRanking(result.updatedGameState, result.updatedCompetitors)[0];
      if (before.id === PLAYER_ID && top.id !== PLAYER_ID) {
        toast({
          title: advisorIsEn ? `📈 ${top.name} is pulling ahead` : `📈 ${top.name} zieht vorbei`,
          description: advisorIsEn
            ? 'K.J. Jordan recommends a strategy review in development.'
            : 'K.J. Jordan empfiehlt einen Strategie-Check in der Entwicklung.',
          action: (
            <ToastAction altText={advisorAlt} onClick={() => setAdvisorOpen(true)}>
              {advisorLabel}
            </ToastAction>
          ),
        });
      }
    }

    const salesAnalysis = analyzeSales(gameState, result);

    // Zeige Quartalsresultate
    setQuarterResults({
      quarter: gameState.quarter,
      year: gameState.year,
      results: { ...result.quarterResults, salesAnalysis },
      newsEvents: result.newsEvents,
      marketData: result.marketData,
      activeEvents: result.quarterResults.activeWorldEvents ?? [],
      upcomingEvents: aiEvents,
      forecast,
    });
    
    // Aktualisiere den Spielzustand für das nächste Quartal
    const nextQuarter = gameState.quarter === 4 ? 1 : gameState.quarter + 1;
    const nextYear = gameState.quarter === 4 ? gameState.year + 1 : gameState.year;
    
    setGameState(prev => ({
      ...result.updatedGameState,
      quarter: nextQuarter,
      year: nextYear,
      competitors: result.updatedCompetitors,
      salesAnalysis,
      totalRevenue: (gameState.totalRevenue || 0) + (result.quarterResults?.totalRevenue || 0),
      worldEvents: [
        ...tickWorldEvents(gameState.worldEvents ?? [], gameState.year, gameState.quarter),
        ...aiEvents,
      ],
      pressArticles: [
        ...recentPress(gameState.pressArticles ?? [], gameState.year, gameState.quarter),
        ...newPress,
      ],
      // Während der Berechnung ist die Oberfläche gesperrt; nur ein bereits
      // laufender Investoren-Pitch kann noch fertig werden. Er darf nicht verloren gehen.
      vcRounds: prev.vcRounds,
      company: {
        ...result.updatedGameState.company,
        cash: result.updatedGameState.company.cash + (prev.company.cash - gameState.company.cash),
      },
    }));
    
    // Show hardware announcement if there's new hardware
    if (newHardware.length > 0) {
      setHardwareAnnouncement({
        isOpen: true,
        newHardware: newHardware
      });
      setAnnouncedHardware(prev => [...prev, ...newHardware.map(hw => hw.name)]);
    }
    
    setCurrentScreen('quarter-results');
  };

  const handleContinueFromResults = async () => {
    if (gameEndCondition) {
      setQuarterResults(null);
      setCurrentScreen('game-end');
      return;
    }
    // Show newspaper after quarter results
    if (quarterResults && quarterResults.newsEvents && quarterResults.marketData) {
      // Pull AI-generated press articles for this quarter and merge them into
      // the newspaper feed so the player sees the lebendige Presse output.
      let mergedNews = quarterResults.newsEvents;
      try {
        const { year, quarter } = quarterResults;
        const written = user
          ? await LivingWorldService.writeMissingPress(gameState.worldEvents ?? [], gameState.pressArticles ?? [], year, quarter)
          : [];
        if (written.length > 0) {
          setGameState(prev => ({ ...prev, pressArticles: [...(prev.pressArticles ?? []), ...written] }));
        }
        const articles = [...written, ...(gameState.pressArticles ?? [])]
          .filter(a => a.game_year === year && a.game_quarter === quarter);
          if (articles.length > 0) {
            const mapCategory = (c: string): 'tech' | 'market' | 'world' | 'competitor' => {
              if (c === 'tech' || c === 'market' || c === 'competitor' || c === 'world') return c;
              return 'world';
            };
            const aiNews = articles.map((a) => ({
              id: `ai-${a.id}`,
              year: quarterResults.year,
              quarter: quarterResults.quarter,
              category: mapCategory(a.category),
              headline: a.headline,
              content: a.body,
            }));
            // AI-generated articles lead (they're event-driven and fresh).
            // Meldungen über Rivalen folgen nach den Ereignissen des Quartals.
            mergedNews = [
              ...aiNews.filter(n => n.category !== 'competitor'), ...quarterResults.newsEvents,
              ...aiNews.filter(n => n.category === 'competitor'),
            ];
          }
      } catch (e) {
        console.warn('Failed to fetch AI press articles', e);
      }

      setNewspaper({
        isOpen: true,
        quarter: quarterResults.quarter,
        year: quarterResults.year,
        newsEvents: mergedNews,
        marketData: quarterResults.marketData
      });
    }

    // Jahreshauptversammlung am Jahresende: gerade abgelaufenes Quartal war Q4
    if (quarterResults && quarterResults.quarter === 4) {
      const closedYear = quarterResults.year;
      const summary = yearRevenueRef.current.year === closedYear
        ? yearRevenueRef.current
        : { year: closedYear, total: 0, modelsReleased: 0 };
      setAnnualMeeting({
        isOpen: true,
        year: closedYear,
        yearRevenue: summary.total,
        cash: gameState.company.cash,
        reputation: gameState.company.reputation,
        marketShare: gameState.company.marketShare,
        modelsReleased: summary.modelsReleased,
      });
      // Reset für das neue Jahr
      yearRevenueRef.current = { year: closedYear + 1, total: 0, modelsReleased: 0 };
    }

    setCurrentScreen('dashboard');
    setQuarterResults(null);
  };


  const handleStartMegaProject = (id: MegaProjectId) => {
    setGameState(prev => ({
      ...prev,
      megaProjects: { ...(prev.megaProjects ?? {}), [id]: { status: 'building' as const, quartersDone: 0 } },
    }));
    toast({ title: tt('lategame:started', { name: tt(`lategame:projects.${id}.name`) }) });
  };

  const handlePriceChange = (modelId: string, price: number) => {
    setGameState(prev => ({ ...prev, models: withPrice(prev.models, modelId, price) }));
  };

  const handleProductionChange = (modelId: string, quantity: number | null) => {
    setGameState(prev => ({ ...prev, models: withProduction(prev.models, modelId, quantity) }));
  };

  const handleClearStock = (modelId: string) => {
    setGameState(prev => clearStock(prev, modelId));
  };

  const handleDiscontinueModel = (modelId: string) => {
    setGameState(prev => discontinue(prev, modelId));

    const model = gameState.models.find(m => m.id === modelId);
    if (model) {
      toast({
        title: "Computer eingestellt",
        description: `${model.name} wurde vom Markt genommen.`
      });
    }
  };

  const handleGameRestart = () => {
    resetSessionState();
    setCurrentScreen('intro');
    setShowSaveManager(false);
    setGameState(createNewGame());
  };

  const handleLoadGame = async (saved: GameState) => {
    let loadedGameState: GameState = { ...saved, models: withUniqueModelIds(saved.models ?? []) };
    // Alte Spielstände: Team, Kredite usw. lagen je Benutzer in der Datenbank.
    // Schlägt das Lesen fehl, wird NICHT geladen — sonst wären Team und Schulden weg.
    if (isLegacySave(saved) && user) {
      const playthrough = await importLegacyPlaythrough(user.id);
      loadedGameState = { ...loadedGameState, ...playthrough };
    }
    resetSessionState();
    // Anti-Save-Scum: Lade-Zähler + Reputations-Penalty bei wiederholtem Reload desselben Quartals.
    const { next, penaltyApplied } = registerLoad(
      loadedGameState.loadGuard, loadedGameState.year, loadedGameState.quarter,
    );
    const patched: GameState = {
      ...loadedGameState,
      // Salt persistieren: alte Saves bekommen jetzt einen.
      seedSalt: loadedGameState.seedSalt ?? generateSeedSalt(),
      loadGuard: next,
      company: penaltyApplied
        ? { ...loadedGameState.company, reputation: Math.max(0, loadedGameState.company.reputation - SAVE_SCUM_REPUTATION_PENALTY) }
        : loadedGameState.company,
    };
    setGameState(patched);
    setCurrentScreen('dashboard');
    setShowSaveManager(false);

    if (penaltyApplied) {
      toast({
        title: 'Save-Scumming erkannt',
        description: `Dasselbe Quartal wurde ≥${SAVE_SCUM_THRESHOLD}× geladen. Reputation −${SAVE_SCUM_REPUTATION_PENALTY}.`,
        variant: 'destructive',
      });
    } else if (next.loadCount >= 2) {
      toast({
        title: 'Hinweis',
        description: `Quartal Q${loadedGameState.quarter}/${loadedGameState.year} wurde bereits ${next.loadCount}× geladen — RNG bleibt identisch.`,
      });
    }
  };

  const handleOpenSaveManager = () => {
    setShowSaveManager(true);
  };

  const handleContinueGame = async () => {
    if (!user) {
      toast({ title: t('game:intro.noSavedGames'), variant: 'destructive' });
      return;
    }
    try {
      const { data, error } = await supabase
        .from('save_games')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      if (!data || data.length === 0) {
        toast({ title: t('game:intro.noSavedGames'), variant: 'destructive' });
        return;
      }
      await handleLoadGame(data[0].game_state as unknown as GameState);
    } catch (err) {
      console.error('[ContinueGame] failed:', err);
      toast({ title: tt('toast:saveGame.loadError'), variant: 'destructive' });
    }
  };

  // Auth state management
  useEffect(() => {
    // Use ModelRevisionManager to migrate existing models on first load
    if (gameState.models.length > 0 && !gameState.models[0].revision) {
      console.log('🔄 Migrating existing models to revision system...');
      const migrateModels = async () => {
        const { ModelRevisionManager } = await import('@/types/ComputerModel');
        setGameState(prev => ({
          ...prev,
          models: ModelRevisionManager.migrateExistingModels(prev.models)
        }));
      };
      migrateModels();
    }

    // Sync with SaveGameManager if authenticated
    if (user && gameState.company) {
      try {
        const autoSave = async () => {
          const { SaveGameManager } = await import('@/components/SaveGameManager');
          // Note: SaveGameManager doesn't have autoSave method, skipping for now
          console.log('Auto-save functionality needs implementation');
        };
        autoSave();
      } catch (error) {
        console.log('Auto-save failed:', error);
      }
    }
  }, [gameState, user]);

  // Authentication state management
  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const renderCurrentScreen = () => {
    switch (currentScreen) {
      case 'intro':
        return <GameIntro onComplete={handleIntroComplete} user={user} onContinueGame={handleContinueGame} onOpenLoadManager={handleOpenSaveManager} />;
      
      case 'company-setup':
        return <CompanySetup onSetupComplete={handleCompanySetup} />;
      
      case 'dashboard':
        return (
        <GameDashboard
          gameState={gameState}
          onNextTurn={handleNextTurn}
          onBudgetChange={handleBudgetChange}
          onDevelopNewModel={handleDevelopNewModel}
          onDiscontinueModel={handleDiscontinueModel}
          onPriceChange={handlePriceChange}
          onProductionChange={handleProductionChange}
          onClearStock={handleClearStock}
          onOperations={update => setGameState(update)}
          onOpenSaveManager={handleOpenSaveManager}
          onStaffChange={(staff) => setGameState(prev => ({
            ...prev, staff, company: { ...prev.company, employees: staff.length },
          }))}
          onLoanTaken={(loan) => setGameState(prev => ({
            ...prev,
            loans: [...(prev.loans ?? []), loan],
            company: { ...prev.company, cash: prev.company.cash + loan.principal },
          }))}
          onVcRoundChange={(round) => setGameState(prev => ({
            ...prev,
            vcRounds: [...(prev.vcRounds ?? []).filter(r => r.id !== round.id), round],
            company: round.status === 'accepted'
              ? { ...prev.company, cash: prev.company.cash + (round.cash_received ?? 0) }
              : prev.company,
          }))}
          isProcessingTurn={isProcessingTurn}
          focusTab={focusTab}
          researchStaff={staffAgg.byRole?.researcher ?? 0}
          onStartMegaProject={handleStartMegaProject}
        />
        );
      
      case 'development':
        return (
          <ComputerDevelopment 
            onBack={() => setCurrentScreen('dashboard')}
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
      
      case 'quarter-results':
        return quarterResults ? (
          <QuarterResults 
            quarter={quarterResults.quarter}
            year={quarterResults.year}
            results={quarterResults.results}
            aiEvents={quarterResults.activeEvents ?? []}
            upcomingEvents={quarterResults.upcomingEvents ?? []}
            forecast={quarterResults.forecast}
            isFinal={!!gameEndCondition}
            onContinue={handleContinueFromResults}
          />
        ) : null;
      
      case 'game-end':
        return gameEndCondition ? (
          <GameEnd
            gameEndCondition={gameEndCondition}
            gameState={gameState}
            competitors={gameState.competitors}
            onRestart={handleGameRestart}
          />
        ) : null;
      
      default:
        return <GameIntro onComplete={handleIntroComplete} user={user} onContinueGame={handleContinueGame} onOpenLoadManager={handleOpenSaveManager} />;
    }
  };

  return (
    <>
      <MusicToggle />
      {renderCurrentScreen()}
      {/* Während der Berechnung nichts verändern lassen — es ginge beim Übernehmen verloren. */}
      {isProcessingTurn && <div className="fixed inset-0 z-[60] cursor-wait" aria-hidden="true" />}
      
      {/* Hardware Announcement Dialog */}
      <HardwareAnnouncement
        isOpen={hardwareAnnouncement.isOpen}
        onClose={() => setHardwareAnnouncement({ isOpen: false, newHardware: [] })}
        newHardware={hardwareAnnouncement.newHardware}
        currentYear={gameState.year}
        currentQuarter={gameState.quarter}
      />
      
      {/* Newspaper Dialog */}
      <Newspaper
        isOpen={newspaper.isOpen}
        onClose={() => setNewspaper({ isOpen: false, quarter: 1, year: 1983, newsEvents: [], marketData: null })}
        quarter={newspaper.quarter}
        year={newspaper.year}
        newsEvents={newspaper.newsEvents}
        marketData={newspaper.marketData}
      />
      
      {/* Save Game Manager */}
      <SaveGameManager
        gameState={gameState}
        onLoadGame={handleLoadGame}
        isOpen={showSaveManager}
        onClose={() => setShowSaveManager(false)}
        user={user}
      />

      {/* Jahreshauptversammlung (Phase 3a) */}
      {annualMeeting && (
        <AnnualMeeting
          isOpen={annualMeeting.isOpen}
          onClose={() => setAnnualMeeting(null)}
          year={annualMeeting.year}
          yearRevenue={annualMeeting.yearRevenue}
          cash={annualMeeting.cash}
          reputation={annualMeeting.reputation}
          marketShare={annualMeeting.marketShare}
          modelsReleased={annualMeeting.modelsReleased}
          companyValue={playerValue(gameState).total}
          valueRank={valueRanking(gameState, gameState.competitors).findIndex(r => r.id === PLAYER_ID) + 1}
          competitors={gameState.competitors}
        />
      )}

      {/* Floating advisor companion + full chat — only on the dashboard */}
      {currentScreen === 'dashboard' && (
        <>
          <AdvisorCompanion
            budget={gameState.budget}
            staffAgg={staffAgg}
            cash={gameState.company.cash}
            lastQuarterRevenue={gameState.company.monthlyIncome * 3}
            hasActiveModels={(gameState.models ?? []).some((m: any) => m.status === 'development' || m.status === 'released')}
            activeModelsCount={(gameState.models ?? []).filter((m: any) => m.status === 'development' || m.status === 'released').length}
            competitorAvgMarketShare={
              gameState.competitors.reduce((s, c) => s + c.marketShare, 0) / Math.max(1, gameState.competitors.length)
            }
            companyName={gameState.company.name}
            quarter={gameState.quarter}
            year={gameState.year}
            reputation={gameState.company.reputation}
            marketShare={gameState.company.marketShare}
            readiness={turnReadiness}
            checklistOpen={checklistOpen}
            onCloseChecklist={() => setChecklistOpen(false)}
            onProceedAnyway={async () => {
              setChecklistOpen(false);
              setTurnReadiness(null);
              await runTurn();
            }}
            onNavigateTab={(tab: ReadinessTab) => {
              setFocusTab(tab);
              window.setTimeout(() => setFocusTab(null), 100);
            }}
          />
          <AdvisorChat
            isOpen={advisorOpen}
            onClose={() => setAdvisorOpen(false)}
            gameContext={{
              year: gameState.year,
              quarter: gameState.quarter,
              company: {
                name: gameState.company.name,
                cash: gameState.company.cash,
                reputation: gameState.company.reputation,
                marketShare: gameState.company.marketShare,
              },
              budget: gameState.budget,
              activeModels: (gameState.models || []).map((m: any) => ({
                name: m.name,
                price: m.price,
                status: m.status,
              })),
            }}
          />
        </>
      )}
    </>
  );
};

export default Index;