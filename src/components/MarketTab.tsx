// Was am Markt tatsächlich verkauft wurde — alle Zahlen aus der letzten Runde.

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "react-i18next";
import { Cpu, DollarSign, TrendingUp } from "lucide-react";
import { SalesAnalysisCard } from "@/components/SalesAnalysisCard";
import { formatters } from "@/lib/i18n";
import { MARKET_SEGMENTS } from "@/lib/game/Market";
import type { MarketReport } from "@/lib/game/MarketReport";
import type { SalesAnalysis } from "@/lib/game/SalesAnalysis";

interface MarketTabProps {
  /** Berichte der letzten Quartale, neuester zuletzt. */
  reports: MarketReport[];
  analysis?: SalesAnalysis;
}

export const MarketTab = ({ reports, analysis }: MarketTabProps) => {
  const { t } = useTranslation(["economy", "reports"]);
  const report = reports.at(-1);
  const money = (n: number) => `$${formatters.number(Math.round(n))}`;
  const count = (n: number) => formatters.number(n);

  if (!report) return <p className="text-muted-foreground">{t("economy:market.noData")}</p>;
  const { growth } = report;

  const cards = [
    { key: "totalMarket", icon: DollarSign, value: money(report.value), note: t("economy:market.estimatedMarketVolume", { units: count(report.units) }) },
    {
      key: "growth", icon: TrendingUp,
      value: growth === null ? "–" : `${growth >= 0 ? "+" : "−"}${formatters.number(Math.abs(Math.round(growth * 1000) / 10))} %`,
      note: t(growth === null ? "economy:market.noGrowth" : "economy:market.yearlyGrowth"),
    },
    { key: "avgPrice", icon: Cpu, value: report.units > 0 ? money(report.value / report.units) : "–", note: t("economy:market.averagePrice") },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold neon-text text-neon-green">{t("economy:market.marketAnalysis")}</h2>
        <p className="text-neon-cyan font-mono">
          {t("economy:market.currentMarketSituation", { quarter: formatters.quarter(report.quarter, report.year) })}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map(({ key, icon: Icon, value, note }) => (
          <Card key={key} className="retro-border bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg text-neon-green flex items-center gap-2"><Icon className="w-5 h-5" />{t(`economy:market.${key}`)}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-mono text-neon-cyan">{value}</div>
              <p className="text-sm text-muted-foreground mt-1">{note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="retro-border bg-card/80 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-xl text-neon-green">{t("economy:market.segments")}</CardTitle>
          <CardDescription>{t("economy:market.segmentsDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-sm">
          {MARKET_SEGMENTS.map(s => {
            const r = report.segments[s];
            const rows: [string, string][] = [
              ["buyers", count(r.buyers)], ["sold", count(r.sold)],
              ["paid", r.sold > 0 ? money(r.averagePrice) : "–"], ["yourUnits", count(r.playerUnits)],
            ];
            return (
              <div key={s} className="p-4 border rounded-lg space-y-1">
                <h4 className="font-semibold text-neon-cyan">{t(`reports:segments.${s}`)}</h4>
                {r.buyers === 0 ? <p className="text-muted-foreground">{t("economy:market.empty")}</p> : rows.map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{t(`economy:market.${key}`)}</span><span className="font-mono">{value}</span>
                  </div>
                ))}
                {r.bestseller && (
                  <p className="text-xs text-muted-foreground pt-1">
                    {t("economy:market.bestseller")}: {r.bestseller.name} ({r.bestseller.firm}), {money(r.bestseller.price)}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {analysis && <SalesAnalysisCard analysis={analysis} />}
    </div>
  );
};
