import { AdvisorChat } from "@/components/AdvisorChat";
import { AdvisorCompanion } from "@/components/AdvisorCompanion";
import type { GameState } from "@/lib/game/NewGame";
import type { ReadinessTab, TurnReadinessResult } from "@/lib/game/TurnReadiness";
import type { StaffAggregate } from "@/services/StaffService";

interface Props {
  slot: HTMLElement | null;
  gameState: GameState;
  staff: StaffAggregate;
  readiness: TurnReadinessResult | null;
  checklistOpen: boolean;
  onCloseChecklist: () => void;
  onProceedAnyway: () => void | Promise<void>;
  onNavigateTab: (tab: ReadinessTab) => void;
  chatOpen: boolean;
  onCloseChat: () => void;
}

/** Berater auf dem Dashboard: die Figur am Rand und das große Gesprächsfenster. */
export const DashboardAdvisor = ({
  slot, gameState, staff, readiness, checklistOpen, onCloseChecklist, onProceedAnyway, onNavigateTab, chatOpen, onCloseChat,
}: Props) => {
  const { company, budget, quarter, year, competitors } = gameState;
  const models = gameState.models ?? [];
  const active = models.filter(m => m.status === "development" || m.status === "released").length;

  return (
    <>
      <AdvisorCompanion
        slot={slot}
        budget={budget}
        staffAgg={staff}
        cash={company.cash}
        lastQuarterRevenue={company.monthlyIncome * 3}
        hasActiveModels={active > 0}
        activeModelsCount={active}
        competitorAvgMarketShare={competitors.reduce((s, c) => s + c.marketShare, 0) / Math.max(1, competitors.length)}
        companyName={company.name}
        quarter={quarter}
        year={year}
        reputation={company.reputation}
        marketShare={company.marketShare}
        readiness={readiness}
        checklistOpen={checklistOpen}
        onCloseChecklist={onCloseChecklist}
        onProceedAnyway={onProceedAnyway}
        onNavigateTab={onNavigateTab}
      />
      <AdvisorChat
        isOpen={chatOpen}
        onClose={onCloseChat}
        gameContext={{
          year,
          quarter,
          company: { name: company.name, cash: company.cash, reputation: company.reputation, marketShare: company.marketShare },
          budget,
          activeModels: models.map(m => ({ name: m.name, price: m.price, status: m.status })),
        }}
      />
    </>
  );
};
