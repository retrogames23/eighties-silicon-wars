import { useTranslation } from "react-i18next";
import { Why } from "@/components/desk/List";
import { WorldEvents } from "@/components/report/WorldEvents";
import { SalesAnalysisDetails } from "@/components/SalesAnalysisDetails";
import { firmName } from "@/components/YearReportView";
import type { PlayedQuarter } from "@/hooks/useQuarterTurn";
import { biggestGap } from "@/lib/game/ReportStory";
import type { SalesAnalysis, SalesChange } from "@/lib/game/SalesAnalysis";
import { formatters } from "@/lib/i18n";

/** Kleinere Gründe stehen nur noch in der Liste. */
const SHOWN = 4;

/** Der wichtigste Grund als Satz, dann die nächsten, dann die größte Lücke. */
export const ReasonStep = ({ played }: { played: PlayedQuarter }) => {
  const { t } = useTranslation(["story", "reports"]);
  const analysis: SalesAnalysis = played.results.salesAnalysis;
  const { before, after } = analysis, changes = analysis.changes ?? [];
  const number = (n: number) => formatters.number(Math.round(Math.abs(n)));
  const signed = (n: number) => `${n > 0 ? "+" : "−"}${number(n)}`;
  const side = (n: number) => n > 0 ? "up" : "down";
  const say = (c: SalesChange) => t(`story:causes.${c.cause}.${side(c.units)}`, { firm: c.rival && firmName(c.rival) });
  const gap = biggestGap(analysis);
  const expected = played.forecast?.units;

  return (
    <>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{t("story:reason.title")}</h2>
        <p className="font-display text-4xl font-semibold leading-tight md:text-5xl">{t("story:result.units", { units: number(after) })}</p>
        <p className="text-muted-foreground">
          {before > 0 && `${t(after === before ? "story:reason.same" : after > before ? "story:reason.more" : "story:reason.fewer", { units: number(after - before) })} `}
          {expected && t("story:reason.expected", { from: number(expected.low), to: number(expected.high) })}
        </p>
      </div>

      {changes.length > 0 && (
        <section className="space-y-3">
          <p data-reason className="text-xl font-semibold leading-snug">{say(changes[0])} <span className={changes[0].units > 0 ? "text-primary" : "text-destructive"}>({signed(changes[0].units)})</span></p>
          {changes.length > 1 && (
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {changes.slice(1, SHOWN).map(c => (
                <li key={c.rival ?? c.cause} className="flex items-baseline justify-between gap-4 px-3 py-2.5">
                  <span>{say(c)}</span><span className={`font-semibold ${c.units > 0 ? "text-primary" : "text-destructive"}`}>{signed(c.units)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {gap && (
        <section className="rounded-lg border border-amber/40 bg-amber/10 p-3">
          <h3 className="font-semibold">{t("story:gap.title")}</h3>
          <p className="text-sm">{t(`story:gap.${gap.kind}`, { units: number(gap.units) })}</p>
        </section>
      )}

      {played.activeEvents.length > 0 && <WorldEvents title={t("story:events.active")} events={played.activeEvents} />}

      <Why title={t("story:reason.all")}><div className="text-foreground"><SalesAnalysisDetails analysis={analysis} /></div></Why>
    </>
  );
};
