import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TurnBar } from "@/components/frame/TurnBar";
import { ForecastCard } from "@/components/ForecastCard";
import { useForecast } from "@/hooks/useForecast";
import { investorsApprove } from "@/lib/game/Shareholders";
import type { MarketReport } from "@/lib/game/MarketReport";
import type { SalesAnalysis } from "@/lib/game/SalesAnalysis";
import { CompanyValueCard } from "@/components/CompanyValueCard";
import { InvestorsCard } from "@/components/InvestorsCard";
import { CompanyAccount } from "@/components/CompanyAccount";
import { DevelopmentTab } from "@/components/DevelopmentTab";
import { MarketTab } from "@/components/MarketTab";
import { OperatingCreditCard } from "@/components/OperatingCreditCard";
import type { GameState as Playthrough } from "@/lib/game/NewGame";
import { RivalsPanel } from "@/components/RivalsPanel";
import { CompanyManagement } from "@/components/CompanyManagement";
import EmployeesPanel from "@/components/EmployeesPanel";
import { HeadquartersTab } from "@/components/HeadquartersTab";
import { FinancingPanel } from "@/components/FinancingPanel";
import { YearArchiveCard } from "@/components/YearArchiveCard";
import type { Chronicle } from "@/lib/game/Chronicle";
import { MegaProjectsPanel, MarketThreatsCard } from "@/components/MegaProjectsPanel";
import type { PriceWar } from "@/lib/game/LateGame";
import { playerProjectFirm, type MegaProjectId, type MegaProjects } from "@/lib/game/Projects";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BarChart3, Building2, Landmark, Monitor, Users } from "lucide-react";

import { type Competitor } from "@/lib/game/types";

import type { ComputerModel } from '@/types/ComputerModel';
import type { Loan, VcRound } from '@/types/financing';
import { StaffService, type StaffMember } from '@/services/StaffService';

interface Budget {
  marketing: number;
  development: number;
  research: number;
  support: number;
}

interface GameState {
  company: {
    name: string;
    logo: string;
    cash: number;
    employees: number;
    reputation: number;
    marketShare: number;
    monthlyIncome: number;
    monthlyExpenses: number;
  };
  quarter: number;
  year: number;
  models: ComputerModel[];
  budget: Budget;
  competitors: Competitor[];
  marketReports?: MarketReport[];
  salesAnalysis?: SalesAnalysis;
  /** Schwierigkeitsgrad (siehe Difficulty.ts). Legacy-Saves → "easy". */
  difficulty?: import("@/lib/game/Difficulty").DifficultyId;
  megaProjects?: MegaProjects;
  chronicle?: Chronicle;
  priceWars?: PriceWar[];
  staff: StaffMember[];
  loans: Loan[];
  operatingCredit?: boolean;
  vcRounds: VcRound[];
  revenueHistory?: number[];
  profitHistory?: number[];
  seedSalt?: string;
}

interface GameDashboardProps {
  gameState: GameState;
  onNextTurn: () => void;
  onBudgetChange: (newBudget: Budget) => void;
  onDevelopNewModel: (family?: string) => void;
  onDiscontinueModel?: (modelId: string) => void;
  onPriceChange: (modelId: string, price: number) => void;
  onProductionChange: (modelId: string, quantity: number | null) => void;
  onClearStock: (modelId: string) => void;
  onOperations: (update: (g: Playthrough) => Playthrough) => void;
  onStaffChange: (staff: StaffMember[]) => void;
  onLoanTaken: (loan: Loan) => void;
  /** Laufende Quartalsverarbeitung → Button zeigt Ladezustand. */
  isProcessingTurn?: boolean;
  /** Der offene Reiter. Er liegt außen, damit er den Besuch in der Werkstatt übersteht. */
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  researchStaff?: number;
  onStartMegaProject?: (id: MegaProjectId) => void;
  onCancelMegaProject?: (id: MegaProjectId) => void;
  /** Hier hängt sich der Berater ein. */
  advisorSlot: (element: HTMLDivElement | null) => void;
}

export type DashboardTab = "account" | "development" | "market" | "management" | "financing";
type CompanySection = "overview" | "projects" | "history";

const TABS: { id: DashboardTab; label: string; icon: LucideIcon }[] = [
  { id: "account", label: "overview", icon: Building2 },
  { id: "development", label: "development", icon: Monitor },
  { id: "market", label: "market", icon: BarChart3 },
  { id: "management", label: "management", icon: Users },
  { id: "financing", label: "financing", icon: Landmark },
];

/** Die Firma mit ihren fünf Bereichen. Navigation und Rundenknopf liegen am Handy unten, sonst links. */
export const GameDashboard = ({
  gameState,
  onNextTurn,
  onBudgetChange,
  onDevelopNewModel,
  onDiscontinueModel,
  onPriceChange,
  onProductionChange,
  onClearStock,
  onOperations,
  onStaffChange,
  onLoanTaken,
  isProcessingTurn = false,
  tab,
  onTabChange,
  researchStaff = 0,
  onStartMegaProject,
  onCancelMegaProject,
  advisorSlot,
}: GameDashboardProps) => {
  const { t } = useTranslation("ui");
  const forecast = useForecast(gameState);
  const [section, setSection] = useState<CompanySection>("overview");

  // Auch ein Tipp auf den offenen Bereich führt nach oben.
  const openTab = (next: DashboardTab) => {
    onTabChange(next);
    window.scrollTo(0, 0);
  };

  return (
    <Tabs
      value={tab} onValueChange={value => openTab(value as DashboardTab)}
      className="md:grid md:grid-cols-[13rem_minmax(0,1fr)]"
    >
      <aside className="fixed inset-x-0 bottom-0 z-30 flex flex-col-reverse border-t bg-card pb-[env(safe-area-inset-bottom)] md:sticky md:inset-auto md:top-[var(--bar-top)] md:h-[calc(100vh-var(--bar-top))] md:flex-col md:self-start md:border-r md:border-t-0">
        <TabsList
          aria-label={t("dashboard.areas")}
          className="grid h-auto grid-cols-5 gap-0 rounded-none border-t bg-transparent p-0 md:flex md:flex-1 md:flex-col md:items-stretch md:justify-start md:gap-1 md:overflow-y-auto md:border-t-0 md:p-3 md:[@media(max-height:30rem)]:gap-0 md:[@media(max-height:30rem)]:py-0"
        >
          {TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger
              key={id} value={id} onClick={() => tab === id && window.scrollTo(0, 0)}
              className="min-h-[52px] flex-col gap-1 rounded-none px-0 py-1.5 text-xs data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none md:min-h-[44px] md:[@media(max-height:30rem)]:min-h-0 md:[@media(max-height:30rem)]:flex-1 md:flex-row md:justify-start md:gap-3 md:rounded-md md:px-3 md:text-sm md:data-[state=active]:bg-muted"
            >
              <Icon className="h-5 w-5" aria-hidden />{t(`dashboard.tabs.${label}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TurnBar forecast={forecast} busy={isProcessingTurn} onNextTurn={onNextTurn} advisorSlot={advisorSlot} />
      </aside>

      <div className="mx-auto w-full max-w-6xl p-4 pb-[calc(var(--bar-bottom)+1rem)] md:p-6">
        <TabsContent value="account" className="mt-0 space-y-4">
          <Tabs value={section} onValueChange={value => setSection(value as CompanySection)}>
            <TabsList className="mb-4 grid h-auto w-full grid-cols-3 md:inline-grid md:w-auto">
              {(["overview", "projects", "history"] as const).map(id => (
                <TabsTrigger key={id} value={id} className="min-h-[44px]">{t(`dashboard.sections.${id}`)}</TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview" className="mt-0 space-y-4">
              <ForecastCard forecast={forecast} />
              <CompanyValueCard gameState={gameState} competitors={gameState.competitors} />
              <InvestorsCard gameState={gameState as unknown as Playthrough} />
              <CompanyAccount gameState={gameState} />
            </TabsContent>
            <TabsContent value="projects" className="mt-0 space-y-4">
                <MegaProjectsPanel
                  year={gameState.year}
                  quarter={gameState.quarter}
                  cash={gameState.company.cash}
                  researchStaff={researchStaff}
                  projects={gameState.megaProjects ?? {}}
                  approved={investorsApprove(gameState.vcRounds)}
                  firm={playerProjectFirm(gameState)}
                  onStart={(id) => onStartMegaProject?.(id)}
                  onCancel={(id) => onCancelMegaProject?.(id)}
                />
            </TabsContent>
            <TabsContent value="history" className="mt-0 space-y-4">
                <YearArchiveCard chronicle={gameState.chronicle} />
                <HeadquartersTab 
                  cash={gameState.company.cash}
                  employees={gameState.company.employees}
                  revenue={gameState.company.monthlyIncome}
                  quarter={gameState.quarter}
                  year={gameState.year}
                  companyName={gameState.company.name}
                />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="development" className="mt-0 space-y-4">
          <DevelopmentTab 
            gameState={gameState as unknown as Playthrough}
            onOperations={onOperations}
            models={gameState.models} 
            onDevelopNewModel={onDevelopNewModel}
            onDiscontinueModel={onDiscontinueModel}
            onPriceChange={onPriceChange}
            forecast={forecast}
            onProductionChange={onProductionChange}
            onClearStock={onClearStock}
            year={gameState.year}
            quarter={gameState.quarter}
          />
        </TabsContent>

        <TabsContent value="market" className="mt-0 space-y-4">
          <MarketThreatsCard
            year={gameState.year}
            quarter={gameState.quarter}
            priceWars={gameState.priceWars ?? []}
            rivalsFightBack={getDifficultyFromGameState(gameState).rivalsFightBack}
          />
          <RivalsPanel rivals={gameState.competitors} />
          <MarketTab reports={gameState.marketReports ?? []} analysis={gameState.salesAnalysis} />
        </TabsContent>

        <TabsContent value="management" className="mt-0 space-y-4">
          <EmployeesPanel
            year={gameState.year}
            quarter={gameState.quarter}
            cash={gameState.company.cash}
            team={gameState.staff ?? []}
            seedKey={gameState.seedSalt ?? ''}
            onTeamChange={onStaffChange}
          />
          <div id="budgets" className="scroll-mt-16">
          <CompanyManagement
            staffAgg={StaffService.aggregate(gameState.staff ?? [])}
            budget={gameState.budget}
            onBudgetChange={onBudgetChange}
            cash={gameState.company.cash}
            lastQuarterRevenue={gameState.company.monthlyIncome * 3}
            hasActiveModels={(gameState.models ?? []).some(m => m.status === 'development' || m.status === 'released')}
          />
          </div>
        </TabsContent>

        <TabsContent value="financing" className="mt-0 space-y-4">
          {forecast && (
            <OperatingCreditCard
              credit={forecast.production.credit}
              active={!!gameState.operatingCredit}
              onToggle={active => onOperations(g => ({ ...g, operatingCredit: active }))}
            />
          )}
          <FinancingPanel
            gameState={gameState as unknown as Playthrough}
            onLoanTaken={onLoanTaken}
            onChange={onOperations}
          />
        </TabsContent>
      </div>
    </Tabs>
  );
};
