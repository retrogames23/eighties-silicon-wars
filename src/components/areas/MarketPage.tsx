import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Figures, Row, Section } from "@/components/desk/List";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/formatters";
import { rivalValue } from "@/lib/game/CompanyValue";
import { characterOf } from "@/lib/game/CompetitorAI";
import { getDifficultyFromGameState } from "@/lib/game/Difficulty";
import { activeDisruptions, activePriceWars } from "@/lib/game/LateGame";
import { MARKET_SEGMENTS } from "@/lib/game/Market";
import { describeMove } from "@/lib/game/RivalNews";
import { formatters } from "@/lib/i18n";

export const MarketPage = () => {
  const { t, i18n } = useTranslation(["desk", "economy", "lategame", "reports", "ui"]);
  const { game, open } = useGame();
  const { year, quarter } = game;
  const report = game.marketReports?.at(-1), analysis = game.salesAnalysis;
  const threats = [
    ...(getDifficultyFromGameState(game).rivalsFightBack ? activeDisruptions(year, quarter) : []).map(id => t(`lategame:threats.disruption.${id}`)),
    ...activePriceWars(game.priceWars ?? [], year, quarter).map(w => t("lategame:threats.priceWar", { firm: characterOf(w.firmId)?.name ?? w.firmId })),
  ];
  const rivals = [...game.competitors].sort((a, b) =>
    Number(a.status === "bankrupt") - Number(b.status === "bankrupt") || b.marketShare - a.marketShare);

  return (
    <>
      {threats.map(text => (
        <p key={text} className="flex items-center gap-2 rounded-lg border border-amber/50 bg-amber/10 px-3 py-2 text-sm"><AlertTriangle className="h-4 w-4 shrink-0 text-amber" />{text}</p>
      ))}

      {!report ? <p className="px-1 text-sm text-muted-foreground">{t("economy:market.noData")}</p> : (
        <>
          <Figures items={[
            [t("economy:market.totalMarket"), formatCompactCurrency(report.value)],
            [t("economy:market.growth"), report.growth === null ? "–" : `${report.growth >= 0 ? "+" : ""}${formatPercent(report.growth * 100)}`],
            [t("economy:market.avgPrice"), report.units > 0 ? formatCurrency(report.value / report.units) : "–"],
          ]} />
          <Section title={t("desk:market.segments")} aside={formatters.quarter(report.quarter, report.year)}>
            {MARKET_SEGMENTS.map(s => {
              const r = report.segments[s];
              return (
                <Row
                  key={s} title={t(`reports:segments.${s}`)} onClick={r.buyers > 0 ? () => open({ kind: "segment", segment: s }) : undefined}
                  detail={r.buyers === 0 ? t("economy:market.empty") : t("desk:market.segmentDetail", { buyers: formatters.number(r.buyers), sold: formatters.number(r.sold) })}
                  value={r.buyers > 0 ? t("desk:market.yours", { units: formatters.number(r.playerUnits) }) : undefined}
                />
              );
            })}
            {analysis && (
              <Row
                title={t("desk:market.analysis")} onClick={() => open({ kind: "sales" })}
                detail={analysis.changes ? t("desk:market.analysisDetail", { after: formatters.number(analysis.after), before: formatters.number(analysis.before) }) : undefined}
              />
            )}
          </Section>
        </>
      )}

      {rivals.length > 0 && (
        <Section title={t("desk:market.rivals")}>
          {rivals.map(f => {
            const gone = f.status === "bankrupt", move = f.moves?.[0];
            return (
              <Row
                key={f.id} title={f.name} faded={gone} onClick={() => open({ kind: "rival", id: f.id })}
                detail={gone ? t("desk:market.rivalGone") : move ? describeMove(move, t, i18n.language).what : t("desk:market.quiet")}
                value={gone ? undefined : formatPercent(f.marketShare)} note={!gone && f.cash !== undefined ? formatCompactCurrency(rivalValue(f)) : undefined}
              />
            );
          })}
        </Section>
      )}
    </>
  );
};
