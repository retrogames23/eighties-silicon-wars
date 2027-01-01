import { Building2, BookOpen, Factory, FileSignature, Handshake, ReceiptText, Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GuideCard } from "@/components/desk/GuideCard";
import { DeskList } from "@/components/desk/DeskList";
import { Row, Section } from "@/components/desk/List";
import { useReportText } from "@/components/YearReportView";
import { HeadquartersBanner } from "@/components/headquarters/LivingOffice";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency } from "@/lib/formatters";
import { accountOf } from "@/lib/game/Account";
import { yearGoal } from "@/lib/game/Chronicle";
import { headquartersOf } from "@/lib/game/Headquarters";
import { characterOf } from "@/lib/game/CompetitorAI";
import { valueRanking } from "@/lib/game/CompanyValue";
import { shows } from "@/lib/game/Desk";
import { PLAYER_ID } from "@/lib/game/Market";
import { levelOf, MEGA_PROJECTS } from "@/lib/game/Projects";
import { formatters } from "@/lib/i18n";

/** Der Schreibtisch und darunter die Firma in wenigen Zeilen. */
export const FirmPage = () => {
  const { t } = useTranslation(["desk", "ui", "lategame"]);
  const { game, open } = useGame();
  const { goal: goalText } = useReportText();

  const ranking = valueRanking(game, game.competitors);
  const rank = ranking.findIndex(r => r.id === PLAYER_ID);
  const goal = yearGoal(game);
  const { totalIncome, totalExpenses } = accountOf(game);
  const { offer, due } = game.bigOrders ?? {};
  const { offer: pact, supplier, chips = [] } = game.pacts ?? {};
  const played = totalIncome + totalExpenses > 0;
  const projects = MEGA_PROJECTS.map(d => ({ id: d.id, state: game.megaProjects?.[d.id] }));
  const building = projects.filter(p => p.state?.status === "building").map(p => t(`lategame:projects.${p.id}.name`));
  const levels = projects.reduce((s, p) => s + levelOf(p.state), 0);
  const house = headquartersOf(game);
  const years = game.chronicle?.reports.length ?? 0;

  return (
    <>
      <button type="button" onClick={() => open({ kind: "headquarters" })} aria-label={t("desk:firm.headquarters")} className="-mx-4 -mt-4 mb-[-0.75rem] block w-[calc(100%+2rem)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:-mx-9 md:-mt-9 md:w-[calc(100%+4.5rem)]">
        <HeadquartersBanner game={game} />
      </button>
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
        {(offer ?? due) && (
          <Row
            icon={Handshake} title={t("desk:firm.order")} onClick={() => open({ kind: "order" })} value={t("desk:order.pieces", { units: formatters.number((offer ?? due)!.units) })}
            detail={`${t(`desk:order.clients.${(offer ?? due)!.client}.name`)}: ${t(offer ? `desk:firm.orderAnswer.${offer.answer ?? "open"}` : "desk:firm.orderDue")}`}
          />
        )}
        {(pact || supplier || chips.length > 0) && (
          <Row
            icon={FileSignature} title={t("desk:pact.title")} onClick={() => open({ kind: "pact" })}
            detail={pact ? `${pact.kind === "supplier" ? t(`desk:pact.makers.${pact.maker}.name`) : characterOf(pact.rival)?.name}: ${t(`desk:firm.pact.${pact.answer ?? "open"}`)}`
              : supplier ? t("desk:firm.supplier", { maker: t(`desk:pact.makers.${supplier.maker}.name`), count: supplier.left }) : t("desk:firm.chips", { count: chips.length })}
          />
        )}
        {shows.projects(game) && (
          <Row
            icon={Factory} title={t("desk:firm.projects")} onClick={() => open({ kind: "projects" })}
            detail={building.length > 0 ? t("desk:firm.projectsBuilding", { name: building.join(", ") }) : levels > 0 ? t("desk:firm.projectsDone", { count: levels }) : t("desk:firm.projectsNone")}
          />
        )}
        {years > 0 && <Row icon={BookOpen} title={t("desk:firm.reports")} detail={t("desk:firm.reportsCount", { count: years })} onClick={() => open({ kind: "reports" })} />}
        <Row icon={Building2} title={t("desk:firm.headquarters")} detail={t(`ui:headquarters.stage.${house.stage}`)} value={formatters.number(house.workforce)} note={t("ui:headquarters.working", { count: house.workforce })} onClick={() => open({ kind: "headquarters" })} />
      </Section>
    </>
  );
};
