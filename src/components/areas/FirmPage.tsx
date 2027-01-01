import { Building2, BookOpen, Factory, ReceiptText, Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GuideCard } from "@/components/desk/GuideCard";
import { DeskList } from "@/components/desk/DeskList";
import { Row, Section } from "@/components/desk/List";
import { useReportText } from "@/components/YearReportView";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency } from "@/lib/formatters";
import { accountOf } from "@/lib/game/Account";
import { yearGoal } from "@/lib/game/Chronicle";
import { valueRanking } from "@/lib/game/CompanyValue";
import { shows } from "@/lib/game/Desk";
import { PLAYER_ID } from "@/lib/game/Market";
import { levelOf, MEGA_PROJECTS } from "@/lib/game/Projects";

/** Der Schreibtisch und darunter die Firma in wenigen Zeilen. */
export const FirmPage = () => {
  const { t } = useTranslation(["desk", "ui", "lategame"]);
  const { game, open } = useGame();
  const { goal: goalText } = useReportText();

  const ranking = valueRanking(game, game.competitors);
  const rank = ranking.findIndex(r => r.id === PLAYER_ID);
  const goal = yearGoal(game);
  const { totalIncome, totalExpenses } = accountOf(game);
  const played = totalIncome + totalExpenses > 0;
  const projects = MEGA_PROJECTS.map(d => ({ id: d.id, state: game.megaProjects?.[d.id] }));
  const building = projects.filter(p => p.state?.status === "building").map(p => t(`lategame:projects.${p.id}.name`));
  const levels = projects.reduce((s, p) => s + levelOf(p.state), 0);
  const years = game.chronicle?.reports.length ?? 0;

  return (
    <>
      <GuideCard />
      <DeskList />
      <Section title={t("desk:firm.title")}>
        <Row
          icon={Trophy} title={t("ui:value.title")} detail={goal ? goalText(goal) : undefined} onClick={() => open({ kind: "value" })}
          value={formatCompactCurrency(ranking[rank].value)} note={t("desk:firm.rank", { rank: rank + 1, of: ranking.length })}
        />
        {played && (
          <Row
            icon={ReceiptText} title={t("desk:firm.lastQuarter")} onClick={() => open({ kind: "account" })}
            detail={t("desk:firm.lastQuarterDetail", { income: formatCompactCurrency(totalIncome), expenses: formatCompactCurrency(totalExpenses) })}
            value={<span className={totalIncome < totalExpenses ? "text-destructive" : ""}>{formatCompactCurrency(totalIncome - totalExpenses)}</span>} note={t(totalIncome < totalExpenses ? "desk:firm.loss" : "desk:firm.profit")}
          />
        )}
        {shows.projects(game) && (
          <Row
            icon={Factory} title={t("desk:firm.projects")} onClick={() => open({ kind: "projects" })}
            detail={building.length > 0 ? t("desk:firm.projectsBuilding", { name: building.join(", ") }) : levels > 0 ? t("desk:firm.projectsDone", { count: levels }) : t("desk:firm.projectsNone")}
          />
        )}
        {years > 0 && <Row icon={BookOpen} title={t("desk:firm.reports")} detail={t("desk:firm.reportsCount", { count: years })} onClick={() => open({ kind: "reports" })} />}
        <Row icon={Building2} title={t("desk:firm.headquarters")} onClick={() => open({ kind: "headquarters" })} />
      </Section>
    </>
  );
};
