// Rückblick am Spielende: Verlauf, prägende Entscheidungen in Dollar und der Abstand zur anderen Firma.

import { History } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { firmName, useReportText } from "@/components/YearReportView";
import { reviewGame } from "@/lib/game/Chronicle";
import type { GameState } from "@/lib/game/NewGame";

export const GameReview = ({ gameState, won }: { gameState: GameState; won: boolean }) => {
  const { t, money, count, cause } = useReportText();
  const { items, rival, turningPoint, since } = reviewGame(gameState);
  const reports = gameState.chronicle?.reports ?? [];
  const plus = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;
  const tone = (n: number) => n >= 0 ? "text-green-400" : "text-red-400";
  const mistake = items.find(i => i.amount < 0);

  return (
    <Card className="retro-border bg-card/20 backdrop-blur-sm mb-8">
      <CardHeader>
        <CardTitle className="text-xl text-neon-green flex items-center gap-2"><History className="w-6 h-6" />{t("review.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-8 text-sm">
        {since && (since.year > 1983 || since.quarter > 1) && (
          <p className="text-muted-foreground">{t("review.since", { quarter: since.quarter, year: since.year })}</p>
        )}

        {items.length > 0 && (
          <section className="space-y-3">
            <h3 className="font-semibold text-neon-cyan">{t("review.decisions")}</h3>
            {items.map(i => (
              <div key={i.kind} data-review={i.kind} className="flex justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-semibold">{t(`review.items.${i.kind}.title`, { name: i.name })}</div>
                  <p className="text-muted-foreground">
                    {t(`review.items.${i.kind}.text`, { units: count(i.units ?? 0), got: money(i.got ?? 0), paid: money(i.paid ?? 0) })}
                  </p>
                </div>
                <span className={`font-mono whitespace-nowrap ${tone(i.amount)}`}>{plus(i.amount)}</span>
              </div>
            ))}
          </section>
        )}

        {rival && (
          <section className="space-y-1">
            <h3 className="font-semibold text-neon-cyan">{t(won ? "review.leadTitle" : "review.gapTitle", { firm: firmName(rival.id) })}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-muted-foreground text-right">
                    <th /><th className="font-normal px-1 sm:px-2">{gameState.company.name || t("review.you")}</th>
                    <th className="font-normal px-1 sm:px-2">{firmName(rival.id)}</th><th className="font-normal">{t("review.difference")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rival.parts.map(p => (
                    <tr key={p.part} className="text-right font-mono">
                      <th className="text-left font-normal font-sans text-muted-foreground">{t(`review.parts.${p.part}`)}</th>
                      <td className="px-1 sm:px-2">{money(p.own)}</td><td className="px-1 sm:px-2">{money(p.other)}</td>
                      <td className={tone(p.own - p.other)}>{plus(p.own - p.other)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {reports.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-semibold text-neon-cyan">{t("review.years")}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-muted-foreground text-right">
                    {(["year", "revenue", "profit", "value", "rank"] as const).map(k => <th key={k} className="font-normal px-1 sm:px-2 first:text-left first:px-0">{t(`review.columns.${k}`)}</th>)}
                    <th className="font-normal text-left pl-2 sm:pl-4">{t("review.columns.goal")}</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map(r => (
                    <tr key={r.year} className="text-right font-mono">
                      <td className="text-left">{r.year}</td><td className="px-1 sm:px-2">{money(r.revenue)}</td>
                      <td className={`px-1 sm:px-2 ${r.profit < 0 ? "text-red-400" : ""}`}>{money(r.profit)}</td>
                      <td className="px-1 sm:px-2">{money(r.value)}</td><td className="px-1 sm:px-2">{r.rank}</td>
                      <td className={`text-left font-sans pl-2 sm:pl-4 whitespace-nowrap ${r.goal?.met ? "text-green-400" : "text-muted-foreground"}`}>
                        {r.goal && t(r.goal.met ? "review.goalMet" : "review.goalMissed", { firm: firmName(r.goal.rival), context: r.goal.defend ? "defend" : undefined })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {turningPoint && (
              <p>
                {t("review.turningPoint", { year: turningPoint.year, from: turningPoint.from, to: turningPoint.to })}
                {turningPoint.cause && ` ${t("review.turningCause", { cause: cause(turningPoint.cause) })}`}
              </p>
            )}
          </section>
        )}

        {mistake && (
          <p className="rounded-md border border-neon-cyan/40 p-3">
            <span className="font-semibold">{t("review.nextTime")}</span> {t(`review.items.${mistake.kind}.advice`)}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
