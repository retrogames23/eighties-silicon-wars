// Hauptversammlung nach dem vierten Quartal: Bilanz, abgerechnete Ziele der Investoren und neue Ziele.

import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useGoalValue } from "@/components/InvestorsCard";
import { playerValue, valueRanking } from "@/lib/game/CompanyValue";
import { measures, type GoalResult } from "@/lib/game/Investors";
import { PLAYER_ID } from "@/lib/game/Market";
import type { GameState } from "@/lib/game/NewGame";
import { investorOf, investorsApprove, lostMajority, shareholders } from "@/lib/game/Shareholders";
import { vcById } from "@/lib/vcCharacters";

interface Props {
  onClose: () => void;
  /** Das gerade abgeschlossene Jahr. */
  year: number;
  results: GoalResult[];
  gameState: GameState;
}

export const AnnualMeeting = ({ onClose, year, results, gameState }: Props) => {
  const { t, i18n } = useTranslation(["ui", "financing"]);
  const value = useGoalValue();
  const money = (n: number) => new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  const percent = (n: number) => `${n.toLocaleString(i18n.language, { maximumFractionDigits: 1 })} %`;
  const { profit, share } = measures(gameState);
  const ranking = valueRanking(gameState, gameState.competitors);
  const rank = ranking.findIndex(r => r.id === PLAYER_ID) + 1;
  const best = ranking.find(r => r.id !== PLAYER_ID);
  const holders = shareholders(gameState.vcRounds);
  const rows: [string, string][] = [
    [t("meeting.revenue"), money((gameState.revenueHistory ?? []).reduce((s, r) => s + r, 0))],
    [t("meeting.profit"), money(profit)],
    [t("meeting.share"), percent(share)],
    [t("meeting.cash"), money(gameState.company.cash)],
    [t("meeting.models"), String(gameState.models.filter(m => m.status !== "development" && m.releaseYear === year).length)],
    [t("value.title"), t("value.withRank", { value: money(playerValue(gameState).total), rank })],
    ...(best ? [[t("meeting.rival", { name: best.name }), money(best.value)] as [string, string]] : []),
  ];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-xl">{t("meeting.title", { year })}</DialogTitle></DialogHeader>
        <div className="space-y-4 text-sm">
          <Card>
            <CardContent className="pt-4 space-y-2">
              {rows.map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{label}</span><span className="font-mono text-right">{amount}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {results.map(r => (
            <div key={r.investor} className="flex gap-3 rounded-md border p-3">
              <img src={vcById(r.investor).image} alt="" width={48} height={48} className="w-12 h-12 rounded-md object-cover shrink-0" />
              <div className="min-w-0 space-y-1">
                <div className={`font-semibold ${r.met ? "text-neon-green" : "text-red-400"}`}>
                  {t(r.met ? "meeting.met" : "meeting.missed", { name: vcById(r.investor).name })}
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
                  <li key={h.id}>{vcById(investorOf(h)).name}: {t(`financing:investors.goals.${h.goal!.kind}`, { target: value(h.goal!.kind, h.goal!.target) })}</li>
                ))}
              </ul>
            </div>
          ) : <p className="text-muted-foreground">{t(rank === 1 ? "meeting.aloneFirst" : "meeting.alone")}</p>}
          {lostMajority(gameState.vcRounds) && (
            <p className="text-yellow-300">{t(investorsApprove(gameState.vcRounds) ? "financing:investors.minorityApproved" : "financing:investors.minorityRefused")}</p>
          )}
          <Button className="w-full" onClick={onClose}>{t("meeting.close")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
