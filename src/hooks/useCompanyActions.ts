import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/hooks/use-toast";
import type { Budget } from "@/lib/game/BudgetRules";
import { withPrice } from "@/lib/game/ModelFactory";
import type { GameState } from "@/lib/game/NewGame";
import { clearStock, discontinue, withProduction } from "@/lib/game/Production";
import { cancelProject, playerProjectFirm, startProject, type MegaProjectId } from "@/lib/game/Projects";
import type { StaffMember } from "@/services/StaffService";
import type { ComputerModel } from "@/types/ComputerModel";
import type { Loan } from "@/types/financing";

/** Entscheidungen des Spielers zwischen zwei Runden. */
export function useCompanyActions(gameState: GameState, setGameState: Dispatch<SetStateAction<GameState>>) {
  const { t } = useTranslation(["toast", "lategame"]);

  return {
    setBudget: (budget: Budget) => setGameState(prev => ({ ...prev, budget })),

    setStaff: (staff: StaffMember[]) => setGameState(prev => ({
      ...prev, staff, company: { ...prev.company, employees: staff.length },
    })),

    takeLoan: (loan: Loan) => setGameState(prev => ({
      ...prev,
      loans: [...(prev.loans ?? []), loan],
      company: { ...prev.company, cash: prev.company.cash + loan.principal },
    })),

    addModel: (model: ComputerModel) => {
      setGameState(prev => ({
        ...prev,
        models: [...prev.models, model],
        company: { ...prev.company, cash: prev.company.cash - model.developmentCost },
      }));
      toast({
        title: t("toast:model.startedTitle"),
        description: t("toast:model.startedDesc", { name: model.name, count: model.developmentTime }),
      });
    },

    setPrice: (modelId: string, price: number) =>
      setGameState(prev => ({ ...prev, models: withPrice(prev.models, modelId, price) })),

    setProduction: (modelId: string, quantity: number | null) =>
      setGameState(prev => ({ ...prev, models: withProduction(prev.models, modelId, quantity) })),

    clearStock: (modelId: string) => setGameState(prev => clearStock(prev, modelId)),

    discontinueModel: (modelId: string) => {
      setGameState(prev => discontinue(prev, modelId));
      const model = gameState.models.find(m => m.id === modelId);
      if (model) {
        toast({ title: t("toast:model.discontinuedTitle"), description: t("toast:model.discontinuedDesc", { name: model.name }) });
      }
    },

    startMegaProject: (id: MegaProjectId) => {
      setGameState(prev => ({
        ...prev, megaProjects: startProject(prev.megaProjects, id, playerProjectFirm(prev).yearRevenue),
      }));
      toast({ title: t("lategame:started", { name: t(`lategame:projects.${id}.name`) }) });
    },

    cancelMegaProject: (id: MegaProjectId) =>
      setGameState(prev => ({ ...prev, megaProjects: cancelProject(prev.megaProjects, id) })),
  };
}
