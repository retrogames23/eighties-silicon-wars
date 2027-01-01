// Investoren der Firma: Anteil, Beitrag, Vertrauen und Jahresziel. Zurückkaufen lässt sich unter „Geld“.

import { formatCurrency } from "@/lib/formatters";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Handshake } from "lucide-react";
import { ACTIVE_STAKE, HELP, investorOf, investorsApprove, lostMajority, shareholders, stakeOf, trustOf } from "@/lib/game/Shareholders";
import { goalKindOf, progress, type GoalKind } from "@/lib/game/Investors";
import type { GameState } from "@/lib/game/NewGame";
import type { VcRound } from "@/types/financing";
import { vcById } from "@/lib/vcCharacters";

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

export const InvestorsCard = ({ gameState }: { gameState: GameState }) => {
  const { t } = useTranslation("financing");
  const holders = shareholders(gameState.vcRounds);
  if (holders.length === 0) return null;
  return (
    <Card className="border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Handshake className="h-5 w-5" />{t("investors.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("investors.intro")}</p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        <MajorityNote rounds={gameState.vcRounds} />
        {holders.map(r => <Investor key={r.id} round={r} gameState={gameState} />)}
      </CardContent>
    </Card>
  );
};

/** Warnung, sobald Investoren die Mehrheit halten. */
export const MajorityNote = ({ rounds }: { rounds: VcRound[] | undefined }) => {
  const { t } = useTranslation("financing");
  const approved = investorsApprove(rounds);
  return lostMajority(rounds) && (
    <p className={approved ? "text-amber" : "text-destructive"}>{t(approved ? "investors.minorityApproved" : "investors.minorityRefused")}</p>
  );
};

export const Investor = ({ round, gameState, portrait = true }: { round: VcRound; gameState: GameState; portrait?: boolean }) => {
  const { t, i18n } = useTranslation("financing");
  const value = useGoalValue();
  const help = useInvestorHelp();
  const stake = stakeOf(round);
  const id = investorOf(round);
  const vc = vcById(id);
  const percent = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  const { goal } = round;
  const started = goal && goal.year === gameState.year;

  return (
    <div className={`flex gap-3 ${portrait ? "border-t border-border pt-4 first:border-0 first:pt-0" : ""}`}>
      {portrait && <img src={vc.image} alt="" width={56} height={56} loading="lazy" className="w-14 h-14 rounded-md object-cover shrink-0" />}
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <span className="font-semibold">{t(`cast.${id}.name`)}</span>{" "}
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
      </div>
    </div>
  );
};
