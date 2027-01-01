import { Cpu, HeartHandshake, Lightbulb, Megaphone, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Figures, Row, Section } from "@/components/desk/List";
import { useGame } from "@/hooks/useGame";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import type { BudgetArea } from "@/lib/game/BudgetRules";
import { applicants, budgetSummary } from "@/lib/game/Desk";
import { StaffService } from "@/services/StaffService";

const AREAS: [BudgetArea, LucideIcon][] = [["development", Cpu], ["marketing", Megaphone], ["research", Lightbulb], ["support", HeartHandshake]];

export const TeamPage = () => {
  const { t } = useTranslation(["desk", "economy"]);
  const { game, open } = useGame();
  const agg = StaffService.aggregate(game.staff);
  const { areas, totalOutflow } = budgetSummary(game, agg);
  const jobs = applicants(game);
  return (
    <>
      <Figures items={[
        [t("desk:team.people"), agg.headcount],
        [t("desk:team.salaries"), formatCurrency(agg.totalSalary)],
        [t("desk:team.morale"), agg.headcount > 0 ? formatPercent(agg.averageMorale) : "–"],
      ]} />
      <Section title={t("desk:team.areas")} aside={t("desk:team.areasAside")}>
        {AREAS.map(([area, icon]) => {
          const s = areas[area], wasted = !s.hasGate && s.currentBudget > 0;
          const waiting = jobs.filter(c => c.role === s.role).length;
          return (
            <Row
              key={area} icon={icon} title={t(`economy:budget.${area}`)} onClick={() => open({ kind: "area", area })} warning={wasted}
              detail={wasted ? t("desk:team.wasted") : `${t("desk:team.crew", { count: s.headcountInRole })} · ${t("desk:team.applicants", { count: waiting })}`}
              value={formatCurrency(s.currentBudget)}
              note={s.hasGate && s.recommended !== s.currentBudget ? t("desk:team.advised", { value: formatCurrency(s.recommended) }) : undefined}
            />
          );
        })}
      </Section>
      <p className="px-1 text-sm text-muted-foreground">{t("desk:team.total", { total: formatCurrency(totalOutflow) })}</p>
    </>
  );
};
