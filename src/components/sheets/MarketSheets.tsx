import { useTranslation } from "react-i18next";
import { Facts, Part } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { SalesAnalysisDetails } from "@/components/SalesAnalysisCard";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/formatters";
import { rivalValue } from "@/lib/game/CompanyValue";
import type { MarketSegment } from "@/lib/game/Market";
import { levelOf, MEGA_PROJECTS } from "@/lib/game/Projects";
import { describeMove } from "@/lib/game/RivalNews";
import { formatters } from "@/lib/i18n";

const red = (amount: number) => <span className={amount < 0 ? "text-destructive" : ""}>{formatCompactCurrency(amount)}</span>;

/** Ein Rivale: Zahlen, letzte Entscheidungen mit Grund und seine Geräte. */
export const RivalSheet = ({ id }: { id: string }) => {
  const { t, i18n } = useTranslation(["desk", "ui", "lategame"]);
  const rival = useGame().game.competitors.find(c => c.id === id);
  if (!rival) return null;
  const gone = rival.status === "bankrupt";
  const moves = rival.moves ?? [], projects = MEGA_PROJECTS.filter(d => rival.projects?.[d.id]);
  return (
    <Sheet title={rival.name} hint={t(`ui:competitors.characters.${rival.id}`, { defaultValue: "" })}>
      {gone ? <p>{t("ui:competitors.gone")}</p> : (
        <Facts rows={[
          [t("ui:competitors.market"), formatPercent(rival.marketShare)],
          [t("ui:competitors.reputation"), Math.round(rival.reputation)],
          rival.cash !== undefined && [t("ui:competitors.value"), formatCompactCurrency(rivalValue(rival))],
          rival.cash !== undefined && [t("ui:competitors.cash"), red(rival.cash)],
          !!rival.books && [t("ui:competitors.profit"), red(rival.books.profit)],
        ]} />
      )}
      {moves.length > 0 && (
        <Part title={t("desk:market.moves")}>
          {moves.map(m => {
            const { what, why } = describeMove(m, t, i18n.language);
            return <p key={m.kind}><span className="block font-medium">{what}</span><span className="text-muted-foreground">{why}</span></p>;
          })}
        </Part>
      )}
      {!gone && rival.models.length > 0 && (
        <Part title={t("desk:market.devices")}>
          <ul className="space-y-3">
            {rival.models.map(m => (
              <li key={m.name} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <span className="block break-words font-medium">{m.name}</span>
                  <span className="text-muted-foreground">
                    {[t("ui:competitors.units", { units: formatters.number(m.unitsSold) }), `${t("ui:competitors.performance")} ${m.performance}`,
                      m.soldOut ? t("ui:competitors.soldOut") : (m.stock ?? 0) > 0 && t("ui:competitors.stock", { units: formatters.number(m.stock!) })].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <b className="whitespace-nowrap">{formatCurrency(m.price)}</b>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {!gone && ((rival.capacity?.lines ?? 0) > 0 || projects.length > 0) && (
        <div className="space-y-1 border-t pt-4 text-muted-foreground">
          {(rival.capacity?.lines ?? 0) > 0 && <p>{t("ui:competitors.lines", { lines: rival.capacity!.lines })}</p>}
          {projects.map(d => {
            const project = rival.projects![d.id]!, level = levelOf(project), name = t(`lategame:projects.${d.id}.name`);
            return <p key={d.id}>{project.status === "building" ? t("ui:competitors.projectBuilding", { name, level: level + 1 }) : t("ui:competitors.project", { name, level })}</p>;
          })}
        </div>
      )}
    </Sheet>
  );
};

export const SegmentSheet = ({ segment }: { segment: MarketSegment }) => {
  const { t } = useTranslation(["economy", "reports"]);
  const report = useGame().game.marketReports?.at(-1);
  if (!report) return null;
  const r = report.segments[segment];
  return (
    <Sheet title={t(`reports:segments.${segment}`)} hint={t("economy:market.currentMarketSituation", { quarter: formatters.quarter(report.quarter, report.year) })}>
      <Facts rows={[
        [t("economy:market.buyers"), formatters.number(r.buyers)],
        [t("economy:market.sold"), formatters.number(r.sold)],
        r.sold > 0 && [t("economy:market.paid"), formatCurrency(r.averagePrice)],
        [t("economy:market.yourUnits"), formatters.number(r.playerUnits)],
      ]} />
      {r.bestseller && <p>{t("economy:market.bestseller")}: <b>{r.bestseller.name}</b> ({r.bestseller.firm}), {formatCurrency(r.bestseller.price)}</p>}
    </Sheet>
  );
};

export const SalesSheet = () => {
  const { t } = useTranslation("reports");
  const analysis = useGame().game.salesAnalysis;
  return analysis ? <Sheet title={t("analysis.title")}><SalesAnalysisDetails analysis={analysis} stacked /></Sheet> : null;
};
