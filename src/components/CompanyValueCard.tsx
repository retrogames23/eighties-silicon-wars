// Firmenwert mit Rechenweg und Rangliste — das Spielziel auf einen Blick.

import { Card } from "@/components/ui/card";
import { Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Competitor } from "@/lib/game/types";
import { useReportText } from "@/components/YearReportView";
import { goalLead, yearGoal } from "@/lib/game/Chronicle";
import { playerValue, PROFIT_MULTIPLE, valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID } from "@/lib/game/Market";

interface Props {
  gameState: Parameters<typeof yearGoal>[0];
  competitors: Competitor[];
}

export const CompanyValueCard = ({ gameState, competitors }: Props) => {
  const { t, i18n } = useTranslation(["ui", "reports"]);
  const { goal: goalText } = useReportText();
  const money = (n: number) => new Intl.NumberFormat(i18n.language, {
    style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
  }).format(n);
  const value = playerValue(gameState);
  const ranking = valueRanking(gameState, competitors);
  const rank = ranking.findIndex(r => r.id === PLAYER_ID) + 1;

  const goal = yearGoal(gameState);
  const lead = goal ? goalLead(gameState, goal) : 0;

  const steps: [string, string][] = [
    [t("value.cash"), money(value.cash)],
    [t("value.debt"), value.debt > 0 ? `−${money(value.debt)}` : money(0)],
    ...(value.stock > 0 ? [[t("value.stock"), money(value.stock)] as [string, string]] : []),
    [t("value.profit", { multiple: PROFIT_MULTIPLE, profit: money(value.yearProfit) }), money(value.profitValue)],
    [t("value.ownShare"), `× ${Math.round(value.ownShare * 100)} %`],
  ];

  return (
    <Card className="retro-border bg-card/50 backdrop-blur-sm p-6">
      <h3 className="text-xl font-bold text-neon-green neon-text flex items-center">
        <Trophy className="w-5 h-5 mr-2" />{t("value.title")}
      </h3>
      <p className="text-sm text-muted-foreground mb-4">{t("value.goal")}</p>
      {goal && (
        <p className="text-sm mb-4" data-goal>
          <span className="font-semibold text-neon-cyan">{t("reports:year.goalTitle", { year: goal.year })}:</span> {goalText(goal)}{" "}
          <span className="text-muted-foreground">{t(lead >= 0 ? "reports:year.ahead" : "reports:year.behind", { amount: money(Math.abs(lead)) })}</span>
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
        <div className="space-y-1">
          {steps.map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-2">
              <span className="text-muted-foreground">{label}</span><span className="font-mono whitespace-nowrap">{amount}</span>
            </div>
          ))}
          <div className="flex justify-between gap-2 border-t border-border pt-2 font-bold">
            <span>{t("value.total")}</span><span className="font-mono text-neon-green">{money(value.total)}</span>
          </div>
          <p className="text-muted-foreground pt-1">{t("value.rank", { rank, of: ranking.length })}</p>
        </div>
        <ol className="space-y-1">
          {ranking.map((c, i) => (
            <li key={c.id} className={`flex justify-between gap-2 ${c.id === PLAYER_ID ? "text-neon-green font-bold" : ""} ${c.bankrupt ? "opacity-50" : ""}`}>
              <span className="truncate">{i + 1}. {c.name}</span>
              <span className="font-mono whitespace-nowrap">{c.bankrupt ? t("value.bankrupt") : money(c.value)}</span>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
};
