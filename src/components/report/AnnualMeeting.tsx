// Hauptversammlung als letzter Schritt des Berichts nach dem vierten Quartal: Bilanz, abgerechnete Ziele der Investoren und neue Ziele.

import { formatPercent } from "@/lib/formatters";
import { useTranslation } from "react-i18next";
import { useReportText, YearReportView } from "@/components/YearReportView";
import { Sunset } from "@/components/scene/Sunset";
import { useGoalValue } from "@/components/InvestorsCard";
import { goalLead, yearGoal } from "@/lib/game/Chronicle";
import type { GoalResult } from "@/lib/game/Investors";
import type { GameState } from "@/lib/game/NewGame";
import { investorOf, investorsApprove, lostMajority, shareholders } from "@/lib/game/Shareholders";
import { vcById } from "@/lib/vcCharacters";

interface Props {
  /** Das gerade abgeschlossene Jahr. */
  year: number;
  results: GoalResult[];
  gameState: GameState;
}

export const AnnualMeeting = ({ year, results, gameState }: Props) => {
  const { t } = useTranslation(["ui", "financing", "reports"]);
  const value = useGoalValue();
  const percent = formatPercent;
  const reports = gameState.chronicle?.reports ?? [];
  const index = reports.findIndex(r => r.year === year);
  const report = reports[index];
  const goal = yearGoal(gameState);
  const { goal: goalText, money } = useReportText();
  const holders = shareholders(gameState.vcRounds);

  return (
    <div className="space-y-4 text-sm">
      <Sunset><h2 className="text-4xl leading-none md:text-5xl">{t("meeting.title", { year })}</h2></Sunset>
      {report && <YearReportView report={report} previous={reports[index - 1]} />}

      {results.map(r => (
        <div key={r.investor} className="flex gap-3 rounded-md border p-3">
          <img src={vcById(r.investor).image} alt="" width={48} height={48} className="w-12 h-12 rounded-md object-cover shrink-0" />
          <div className="min-w-0 space-y-1">
            <div className={`font-semibold ${r.met ? "text-neon-green" : "text-destructive"}`}>
              {t(r.met ? "meeting.met" : "meeting.missed", { name: t(`financing:cast.${r.investor}.name`) })}
            </div>
            <p>{t("meeting.compared", { goal: t(`financing:investors.kind.${r.kind}`), target: value(r.kind, r.target), actual: value(r.kind, r.actual) })}</p>
            <p className="text-muted-foreground">
              {r.stakeBefore === r.stakeAfter ? t("meeting.stakeSame", { pct: percent(r.stakeAfter) })
                : t("meeting.stake", { before: percent(r.stakeBefore), after: percent(r.stakeAfter) })}{" "}
              {t("meeting.trust", { trust: r.trust })}
            </p>
          </div>
        </div>
      ))}

      {holders.some(h => h.goal) ? (
        <div>
          <div className="font-semibold">{t("meeting.newGoals", { year: year + 1 })}</div>
          <ul className="list-disc list-inside">
            {holders.filter(h => h.goal).map(h => (
              <li key={h.id}>{t(`financing:cast.${investorOf(h)}.name`)}: {t(`financing:investors.goals.${h.goal!.kind}`, { target: value(h.goal!.kind, h.goal!.target) })}</li>
            ))}
          </ul>
        </div>
      ) : <p className="text-muted-foreground">{t(report?.rank === 1 ? "meeting.aloneFirst" : "meeting.alone")}</p>}
      {lostMajority(gameState.vcRounds) && (
        <p className="text-amber">{t(investorsApprove(gameState.vcRounds) ? "financing:investors.minorityApproved" : "financing:investors.minorityRefused")}</p>
      )}
      {goal && (
        <p className="rounded-md border border-neon-cyan/40 p-3">
          <span className="font-semibold">{t("reports:year.goalTitle", { year: goal.year })}:</span> {goalText(goal)}{" "}
          {t(goal.defend ? "reports:year.ahead" : "reports:year.behind", { amount: money(Math.abs(goalLead(gameState, goal))) })}
        </p>
      )}
    </div>
  );
};
