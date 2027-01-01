// Investoren der Firma: Anteil, Beitrag, Vertrauen, Jahresziel und Rückkauf.

import { ConfirmButton } from "@/components/ConfirmButton";
import { formatCurrency } from "@/lib/formatters";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Handshake } from "lucide-react";
import { ACTIVE_STAKE, HELP, investorOf, investorsApprove, lostMajority, shareholders, stakeOf, trustOf } from "@/lib/game/Shareholders";
import { buyBack, buybackCost, buybackPremium, goalKindOf, progress, type GoalKind } from "@/lib/game/Investors";
import type { GameState } from "@/lib/game/NewGame";
import type { VcRound } from "@/types/financing";
import { vcById } from "@/lib/vcCharacters";

interface Props {
  gameState: GameState;
  /** Ohne Angabe nur Anzeige. */
  onChange?: (update: (g: GameState) => GameState) => void;
}

/** Zielwert in seiner Einheit. */
export const useGoalValue = () => {
  const { t, i18n } = useTranslation("financing");
  return (kind: GoalKind, n: number) => t(`investors.value.${kind}`, {
    n: kind === "profit" ? formatCurrency(n) : n.toLocaleString(i18n.language, { maximumFractionDigits: kind === "share" ? 1 : 0 }),
  });
};

/** Was dieser Investor außer Geld mitbringt. */
export const useInvestorHelp = () => {
  const { t } = useTranslation("financing");
  return (r: Parameters<typeof vcById>[0]) =>
    t(`investors.help.${r}`, { pct: Math.round(Math.abs(1 - Object.values(HELP[r])[0]) * 100) });
};

export const InvestorsCard = ({ gameState, onChange }: Props) => {
  const { t } = useTranslation("financing");
  const holders = shareholders(gameState.vcRounds);
  if (holders.length === 0) return null;
  return (
    <Card className="retro-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Handshake className="h-5 w-5" />{t("investors.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("investors.intro")}</p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {lostMajority(gameState.vcRounds) && (
          <p className={investorsApprove(gameState.vcRounds) ? "text-yellow-300" : "text-red-400"}>
            {t(investorsApprove(gameState.vcRounds) ? "investors.minorityApproved" : "investors.minorityRefused")}
          </p>
        )}
        {holders.map(r => <Investor key={r.id} round={r} gameState={gameState} onChange={onChange} />)}
      </CardContent>
    </Card>
  );
};

const Investor = ({ round, gameState, onChange }: Props & { round: VcRound }) => {
  const { t, i18n } = useTranslation("financing");
  const value = useGoalValue();
  const help = useInvestorHelp();
  const stake = stakeOf(round);
  const [wanted, setWanted] = useState(1);
  const points = Math.min(wanted, stake);
  const id = investorOf(round);
  const vc = vcById(id);
  const percent = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  const cost = buybackCost(gameState, round, points);
  const { goal } = round;
  const started = goal && goal.year === gameState.year;

  return (
    <div className="flex gap-3 border-t border-border pt-4 first:border-0 first:pt-0">
      <img src={vc.image} alt="" width={56} height={56} loading="lazy" className="w-14 h-14 rounded-md object-cover shrink-0" />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <span className="font-semibold">{vc.name}</span>{" "}
          <span className="text-muted-foreground">{t("investors.stake", { pct: percent(stake) })}</span>
        </div>
        <p className={stake >= ACTIVE_STAKE ? "" : "text-muted-foreground"}>
          {stake >= ACTIVE_STAKE ? help(id) : t("investors.inactive", { min: ACTIVE_STAKE })}
        </p>
        <div>
          <div className="flex justify-between text-muted-foreground"><span>{t("investors.trust")}</span><span>{trustOf(round)} / 100</span></div>
          <Progress value={trustOf(round)} className="h-2" />
        </div>
        {goal ? (
          <p>
            <span className="text-neon-cyan">{t("investors.goal", { year: goal.year, goal: t(`investors.goals.${goal.kind}`, { target: value(goal.kind, goal.target) }) })}</span>{" "}
            {started && t("investors.soFar", { actual: value(goal.kind, progress(gameState)[goal.kind]) })}
          </p>
        ) : <p className="text-muted-foreground">{t("investors.goalLater", { goal: t(`investors.kind.${goalKindOf(id)}`) })}</p>}
        {(round.results ?? []).length > 0 && (
          <p className="text-muted-foreground">{t("investors.past")}{" "}
            {round.results!.map(x => `${x.year} ${x.met ? "✓" : "✗"}`).join(" · ")}
          </p>
        )}
        {onChange && (
          <div className="space-y-2 rounded-md bg-muted/20 p-3">
            <div id={`buyback-${round.id}`}>{t("investors.buyback", { points: percent(points), cost: formatCurrency(cost), premium: Math.round((buybackPremium(round) - 1) * 100) })}</div>
            {stake > 1 && <Slider aria-labelledby={`buyback-${round.id}`} min={1} max={Math.ceil(stake)} step={1} value={[Math.ceil(points)]} onValueChange={v => setWanted(v[0])} />}
            <ConfirmButton
              size="sm" variant="outline" className="min-h-[44px]" disabled={cost > gameState.company.cash}
              question={t("investors.question", { points: percent(points), cost: formatCurrency(cost) })}
              consequence={t("investors.consequence", { name: vc.name, left: percent(stake - points) })}
              action={t("investors.buy")}
              onConfirm={() => onChange(g => buyBack(g, round.id, points))}
            >
              {t(cost > gameState.company.cash ? "investors.tooExpensive" : "investors.buy")}
            </ConfirmButton>
            {stake - points < ACTIVE_STAKE && stake >= ACTIVE_STAKE && <p className="text-yellow-300">{t("investors.losesHelp", { min: ACTIVE_STAKE })}</p>}
          </div>
        )}
      </div>
    </div>
  );
};
