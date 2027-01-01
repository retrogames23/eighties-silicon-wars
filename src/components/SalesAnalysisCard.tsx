// Warum sich die Verkäufe geändert haben und wohin die Käufer gegangen sind.

import { formatCurrency } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatters } from "@/lib/i18n";
import { RIVALS } from "@/lib/game/CompetitorAI";
import { MARKET_SEGMENTS } from "@/lib/game/Market";
import { describeMove } from "@/lib/game/RivalNews";
import type { SalesAnalysis, SalesChange } from "@/lib/game/SalesAnalysis";

const firmName = (id: string) => RIVALS.find(r => r.id === id)?.name ?? id;

/** Die Karte im Quartalsbericht. */
export const SalesAnalysisCard = ({ analysis }: { analysis: SalesAnalysis }) => {
  const { t } = useTranslation("reports");
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2"><Search className="w-5 h-5" />{t("analysis.title")}</CardTitle>
      </CardHeader>
      <CardContent><SalesAnalysisDetails analysis={analysis} /></CardContent>
    </Card>
  );
};

export const SalesAnalysisDetails = ({ analysis, stacked = false }: { analysis: SalesAnalysis; stacked?: boolean }) => {
  const { t, i18n } = useTranslation(["reports", "ui"]);
  const count = (n: number) => formatters.number(n);
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${count(Math.abs(n))}`;
  const tone = (n: number) => n > 0 ? "text-green-400" : n < 0 ? "text-red-400" : "";
  const { before, after, changes, segments, moves, crises, endedCrises } = analysis;

  const detail = (c: SalesChange): string => {
    if (c.cause === "rival") {
      return (moves[c.rival!] ?? []).map(m => describeMove(m, t, i18n.language).what).join(" · ") || t("analysis.rivalQuiet");
    }
    if (c.cause === "soldOut") return t(c.units > 0 ? "analysis.soldOutLess" : "analysis.soldOutMore");
    if (c.cause === "rivalsSoldOut") return c.units < 0 ? t("analysis.rivalsSoldOutLess")
      : t("analysis.rivalsSoldOutMore", { firms: (analysis.soldOutRivals ?? []).map(firmName).join(", ") });
    if (c.cause !== "economy") return "";
    return [
      ...crises.map(k => t(`crises.${k}`)),
      ...endedCrises.map(k => t("analysis.crisisOver", { name: t(`crises.${k}`) })),
    ].join(" · ");
  };

  return (
    <div className="space-y-6 text-sm">
      <p className="text-muted-foreground">{t(changes ? "analysis.summary" : "analysis.first", { before: count(before), after: count(after) })}</p>
        {changes && (
          <div className="space-y-2">
            {changes.length === 0 && <p>{t("analysis.unchanged")}</p>}
            {changes.map(c => (
              <div key={c.rival ?? c.cause} className="flex justify-between gap-4">
                <span>
                  {t(`analysis.causes.${c.cause}`, { firm: c.rival && firmName(c.rival) })}
                  {detail(c) && <span className="block text-xs text-muted-foreground">{detail(c)}</span>}
                </span>
                <span className={`whitespace-nowrap ${tone(c.units)}`}>{signed(c.units)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold">
              <span>{t("analysis.total")}</span>
              <span className={`${tone(after - before)}`}>{signed(after - before)}</span>
            </div>
          </div>
        )}

        <div>
          <h4 className="font-semibold mb-2">{t("analysis.flowTitle")}</h4>
          <div className={`grid gap-4 ${stacked ? "" : "md:grid-cols-3"}`}>
            {MARKET_SEGMENTS.filter(s => segments[s].buyers > 0).map(s => {
              const f = segments[s];
              const elsewhere = f.buyers - f.own - f.unaware - f.nothing;
              return (
                <div key={s} className="border rounded-md p-3 space-y-1">
                  <div className="font-semibold text-neon-cyan">{t(`segments.${s}`)}</div>
                  <div className="text-xs text-muted-foreground">{t("analysis.buyers", { formatted: count(f.buyers) })}</div>
                  {([["own", f.own], ["others", elsewhere], ["nothing", f.nothing], ["unaware", f.unaware]] as const).map(([key, n]) => (
                    <div key={key} className="flex justify-between gap-2">
                      <span>{t(`analysis.${key}`)}</span><span className={`${key === "own" ? "text-neon-green" : ""}`}>{count(n)}</span>
                    </div>
                  ))}
                  {f.missed > 0 && <div className="text-xs text-yellow-300">{t("analysis.missed", { units: count(f.missed) })}</div>}
                  {f.lost.map(l => (
                    <div key={l.rival} className="text-xs text-muted-foreground border-t border-border/50 pt-1">
                      <span className="text-foreground">{t("analysis.lostTo", { firm: firmName(l.rival), units: count(l.units) })}</span>{" "}
                      {t("analysis.lostDevice", { device: l.device, price: formatCurrency(l.price) })}
                      {f.own > 0 && `: ${l.edges.length ? l.edges.map(e => t(`analysis.edges.${e}`)).join(", ") : t("analysis.noEdge")}`}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
  );
};
