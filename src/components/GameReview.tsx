// Rückblick am Spielende: prägende Entscheidungen in Dollar, der Abstand zur anderen Firma und der Verlauf.

import { Row, Section, Why } from "@/components/desk/List";
import { firmName, useReportText } from "@/components/YearReportView";
import { formatCompactCurrency } from "@/lib/formatters";
import { reviewGame } from "@/lib/game/Chronicle";
import type { GameState } from "@/lib/game/NewGame";

const signed = (n: number) => <span className={n < 0 ? "text-destructive" : "text-primary"}>{n > 0 ? "+" : ""}{formatCompactCurrency(n)}</span>;

export const GameReview = ({ gameState, won }: { gameState: GameState; won: boolean }) => {
  const { t, money, count, cause } = useReportText();
  const { items, rival, turningPoint, since } = reviewGame(gameState);
  const reports = gameState.chronicle?.reports ?? [];
  const mistake = items.find(i => i.amount < 0);

  return (
    <>
      {mistake && (
        <p className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm">
          <span className="font-semibold">{t("review.nextTime")}</span> {t(`review.items.${mistake.kind}.advice`)}
        </p>
      )}

      {items.length > 0 && (
        <Section title={t("review.decisions")}>
          {items.map(i => (
            <Row
              key={i.kind} title={t(`review.items.${i.kind}.title`, { name: i.name })} value={signed(i.amount)}
              detail={t(`review.items.${i.kind}.text`, { units: count(i.units ?? 0), got: money(i.got ?? 0), paid: money(i.paid ?? 0) })}
            />
          ))}
        </Section>
      )}

      <div className="text-sm">
        {rival && (
          <Why title={t(won ? "review.leadTitle" : "review.gapTitle", { firm: firmName(rival.id) })}>
            <ul className="divide-y rounded-lg border bg-card text-foreground">
              {rival.parts.map(p => (
                <Row key={p.part} title={t(`review.parts.${p.part}`)} value={signed(p.own - p.other)}
                  detail={t("review.compared", { own: formatCompactCurrency(p.own), firm: firmName(rival.id), other: formatCompactCurrency(p.other) })} />
              ))}
            </ul>
          </Why>
        )}
        {reports.length > 0 && (
          <Why title={t("review.years")}>
            {since && (since.year > 1983 || since.quarter > 1) && <p>{t("review.since", { quarter: since.quarter, year: since.year })}</p>}
            {turningPoint && (
              <p>
                {t("review.turningPoint", { year: turningPoint.year, from: turningPoint.from, to: turningPoint.to })}
                {turningPoint.cause && ` ${t("review.turningCause", { cause: cause(turningPoint.cause) })}`}
              </p>
            )}
            <ul className="divide-y rounded-lg border bg-card text-foreground">
              {reports.map(r => (
                <Row
                  key={r.year} title={t("review.year", { year: r.year, rank: r.rank })} value={formatCompactCurrency(r.value)}
                  note={t("review.profit", { amount: formatCompactCurrency(r.profit) })}
                  detail={r.goal && t(r.goal.met ? "review.goalMet" : "review.goalMissed", { firm: firmName(r.goal.rival), context: r.goal.defend ? "defend" : undefined })}
                />
              ))}
            </ul>
          </Why>
        )}
      </div>
    </>
  );
};
