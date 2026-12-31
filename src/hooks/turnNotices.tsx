// Meldungen nach einem Rundenwechsel. Es ist immer nur die neueste zu sehen,
// deshalb steht die wichtigste in jeder Funktion zuletzt.
import type { TFunction } from "i18next";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import { valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID } from "@/lib/game/Market";
import type { GameState } from "@/lib/game/NewGame";
import type { QuarterTurnResult } from "@/lib/game/types";
import { formatCurrency } from "@/lib/formatters";
import { formatters } from "@/lib/i18n";
import { chipText } from "@/utils/chipText";

type T = TFunction<["toast", "ui", "game"]>;

/** Sofort nach der Abrechnung: Notkredit, eigener Chip, fertige Geräte, gekündigter Kredit. */
export function noticeResults(t: T, before: GameState, result: QuarterTurnResult): void {
  if (result.quarterResults.emergencyLoanGranted) {
    toast({ title: t("toast:loan.emergencyTitle"), description: t("toast:loan.emergencyDesc"), variant: "destructive" });
  }

  const chip = result.newCustomChip;
  if (chip) {
    toast({ title: t("toast:chip.title"), description: `${chip.name}: ${chipText(t, { ...chip, year: chip.developedYear })}` });
  }

  for (const model of (result.updatedGameState as GameState).models) {
    const old = before.models.find(m => m.id === model.id);
    if (model.status === "released" && old?.status === "development") {
      toast({ title: t("toast:model.releasedTitle"), description: t("toast:model.releasedDesc", { name: model.name }) });
    }
  }

  // Die Bank hat nach drei verpassten Raten den ganzen Kredit eingezogen.
  if (result.quarterResults.loanInfo?.called > 0) {
    toast({ title: t("toast:loan.calledTitle"), description: t("toast:loan.calledDesc"), variant: "destructive" });
  }
}

/** Kurz vor dem Quartalsbericht: Gehälter und Warnungen des Beraters. */
export function noticeOutlook(
  t: T, before: GameState, result: QuarterTurnResult, headcount: number, openAdvisor: () => void,
): void {
  const askAdvisor = <ToastAction altText={t("toast:advisor.open")} onClick={openAdvisor}>{t("toast:advisor.label")}</ToastAction>;

  const payroll = result.quarterResults.expenses?.salaries ?? 0;
  if (payroll > 0 && headcount > 0) {
    toast({
      title: `💼 ${t("ui:payroll.title", { quarter: formatters.quarter(before.quarter, before.year) })}`,
      description: t("ui:payroll.booked", { amount: formatCurrency(Math.round(payroll)), count: headcount }),
    });
  }

  const cash = result.updatedGameState.company?.cash ?? before.company.cash;
  const monthlyBurn = (before.company.monthlyExpenses ?? 0) || 30000;
  const runwayMonths = monthlyBurn > 0 ? cash / monthlyBurn : Infinity;
  if (runwayMonths < 3 && runwayMonths > 0) {
    toast({
      title: t("toast:advisor.cashTitle"),
      description: t("toast:advisor.cashDesc", { months: formatters.number(Number(runwayMonths.toFixed(1))) }),
      action: askAdvisor,
    });
  }

  // Nur melden, wenn die Führung gerade verloren ging — nicht jedes Quartal erneut.
  const top = valueRanking(result.updatedGameState, result.updatedCompetitors)[0];
  if (valueRanking(before, before.competitors ?? [])[0].id === PLAYER_ID && top.id !== PLAYER_ID) {
    toast({
      title: t("toast:advisor.overtakenTitle", { name: top.name }),
      description: t("toast:advisor.overtakenDesc"),
      action: askAdvisor,
    });
  }
}
