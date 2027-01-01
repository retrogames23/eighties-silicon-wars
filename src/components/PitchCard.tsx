// Neuer Investor: Wahl, berechnetes Angebot und ein Gespräch, das den Preis etwas verschiebt.

import { ConfirmButton } from "@/components/ConfirmButton";
import { formatCurrency } from "@/lib/formatters";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, Loader2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { useGoalValue, useInvestorHelp } from "@/components/InvestorsCard";
import { toast } from "@/hooks/use-toast";
import {
  firstGoal, goalKindOf, invest, maxOffer, MIN_STAKE_PER_ROUND, NEGOTIATION, offerCash, openInvestors, pitchBlock, RATCHET, trustFactor, valuation,
  type InvestorId,
} from "@/lib/game/Investors";
import type { GameState } from "@/lib/game/NewGame";
import { ACTIVE_STAKE, accepted, equityGivenAway, investorOf } from "@/lib/game/Shareholders";
import { LoanService } from "@/services/LoanService";
import { VcPitchService, type CompanySnapshot } from "@/services/VcPitchService";
import { isDailyLimit } from "@/services/AdvisorChatService";
import type { VcRound } from "@/types/financing";
import { sfx } from "@/lib/sfx";
import { vcById } from "@/lib/vcCharacters";

interface Props {
  gameState: GameState;
  onChange: (update: (g: GameState) => GameState) => void;
}

const withRound = (g: GameState, round: VcRound): GameState =>
  // Abgebrochene Gespräche hinterlassen keine Spuren.
  ({ ...g, vcRounds: [...(g.vcRounds ?? []).filter(r => r.id !== round.id && r.status !== "in_progress"), round] });

export const PitchCard = ({ gameState, onChange }: Props) => {
  const { t, i18n } = useTranslation("financing");
  const language = (i18n.language || "de").toLowerCase().startsWith("en") ? "en" as const : "de" as const;
  const goalValue = useGoalValue();
  const help = useInvestorHelp();
  const open = openInvestors(gameState.vcRounds);
  const block = pitchBlock(gameState);
  const money = formatCurrency;

  // Ein bewertetes Gespräch dieses Quartals liegt noch als Angebot auf dem Tisch.
  const offer = (gameState.vcRounds ?? []).find(r => r.status === "in_progress" && r.negotiated_valuation_multiplier !== null
    && r.game_year === gameState.year && r.game_quarter === gameState.quarter);

  const [chosen, setChosen] = useState<InvestorId>("charles");
  const [pct, setPct] = useState(15);
  const [useOfFunds, setUseOfFunds] = useState("");
  const [talk, setTalk] = useState<{ round: VcRound; questions: string[] } | null>(null);
  const [answers, setAnswers] = useState(["", "", ""]);
  const [busy, setBusy] = useState(false);

  const most = maxOffer(gameState.vcRounds);
  const investor = offer ? investorOf(offer) : open.includes(chosen) ? chosen : open[0];
  const share = Math.max(MIN_STAKE_PER_ROUND, Math.min(offer ? offer.offered_equity_pct : pct, most));
  const v = valuation(gameState);
  const multiplier = offer?.negotiated_valuation_multiplier ?? 1;
  const cash = offerCash(gameState, share, multiplier);
  const factor = trustFactor(gameState.vcRounds);

  const accept = () => {
    onChange(g => invest(g, investor, share, offer));
    sfx.success();
    toast({ title: t("vc.toast.investedTitle"), description: t("vc.toast.investedDesc", { amount: money(cash), pct: share }) });
    setTalk(null);
  };
  const decline = () => {
    if (offer) onChange(g => withRound(g, { ...offer, accepted: false, status: "rejected", cash_received: 0 }));
    setTalk(null);
  };

  const setup = () => ({
    offeredEquityPct: share, proposedValuation: Math.round(v.total * factor), useOfFunds,
    vcPersona: language === "en" ? vcById(investor).personaEn : vcById(investor).personaDe,
  });
  const snapshot = (): CompanySnapshot => ({
    companyName: gameState.company.name || t("vc.unnamed"),
    cash: Math.round(gameState.company.cash),
    reputation: Math.round(gameState.company.reputation),
    marketShare: Math.round(gameState.company.marketShare || 0),
    brandAwareness: Math.round(gameState.company.brandAwareness ?? 0),
    outstandingDebt: Math.round(LoanService.outstandingDebt(gameState.loans)),
    equityGivenAwayPct: equityGivenAway(gameState.vcRounds),
    year: gameState.year, quarter: gameState.quarter,
    activeModels: gameState.models.filter(m => m.status === "released")
      .map(m => ({ name: m.name, price: m.price, cpu: m.cpu, releaseYear: m.releaseYear })),
    quarterlyRevenue: Math.round(gameState.company.quarterlyRevenue ?? 0),
    quarterlyProfit: Math.round(gameState.profitHistory?.at(-1) ?? 0),
  });

  const attempt = async (action: () => Promise<void>, title: string) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      // Das Gespräch läuft über den Server und braucht ein Konto.
      const guest = (e as { context?: { status?: number } })?.context?.status === 401;
      const reason = guest ? "guest" : (await isDailyLimit(e)) ? "dailyLimit" : "withoutTalk";
      toast({ title, description: t(`vc.toast.${reason}`), variant: guest ? undefined : "destructive" });
      console.warn("[vc-pitch]", e);
    } finally {
      setBusy(false);
    }
  };
  const start = () => attempt(async () => {
    const started = await VcPitchService.startRound({
      investor, roundNumber: accepted(gameState.vcRounds).length + 1, setup: setup(), company: snapshot(), language,
    });
    setTalk(started);
    setAnswers(["", "", ""]);
    onChange(g => withRound(g, started.round));
  }, t("vc.toast.unreachableTitle"));
  const submit = () => attempt(async () => {
    if (!talk) return;
    const { round } = await VcPitchService.submitAnswers({
      round: talk.round, qna: talk.questions.map((question, i) => ({ question, answer: answers[i] })),
      setup: setup(), company: snapshot(), language,
    });
    onChange(g => withRound(g, round));
    setTalk(null);
  }, t("vc.toast.evalFailedTitle"));

  if (block && !offer) {
    return (
      <Card className="retro-border">
        <CardHeader><CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" />{t("vc.title")}</CardTitle></CardHeader>
        <CardContent className="flex items-start gap-2 text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />{t(`vc.block.${block}`)}
        </CardContent>
      </Card>
    );
  }

  const goal = firstGoal(gameState, investor);

  return (
    <Card className="retro-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" />{t("vc.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("vc.intro", { change: Math.round(RATCHET * 100), min: ACTIVE_STAKE })}</p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {!talk && !offer && (
          <>
            <fieldset className="space-y-2" disabled={busy}>
              <legend className="font-semibold mb-2">{t("vc.choose")}</legend>
              {open.map(id => {
                const vc = vcById(id);
                return (
                  <label key={id} className={`flex gap-3 rounded-lg border-2 p-3 cursor-pointer ${id === investor ? vc.accentClass : "border-border"}`}>
                    <input type="radio" name="investor" className="mt-1" checked={id === investor} onChange={() => setChosen(id)} />
                    <img src={vc.image} alt="" width={64} height={64} loading="lazy" className="w-16 h-16 rounded-md object-cover shrink-0" />
                    <span className="min-w-0">
                      <span className="block font-bold">{vc.name}</span>
                      <span className="block text-muted-foreground">{t("vc.wants", { goal: t(`investors.kind.${goalKindOf(id)}`) })}</span>
                      <span className="block">{help(id)}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <div>
              <Label id="pitch-share">{t("vc.share", { pct: share })}</Label>
              <Slider aria-labelledby="pitch-share" disabled={busy} min={MIN_STAKE_PER_ROUND} max={most} value={[share]} onValueChange={x => setPct(x[0])} />
            </div>
          </>
        )}

        {offer && (
          <div className={`flex gap-3 items-start p-3 rounded-lg border-2 ${vcById(investor).accentClass}`}>
            <img src={vcById(investor).image} alt="" width={64} height={64} className="w-16 h-16 rounded-md object-cover shrink-0" />
            <div className="min-w-0">
              <div className="font-bold">{vcById(investor).name}</div>
              {offer.feedback && <p className="italic text-muted-foreground">{t("vc.quote", { text: offer.feedback })}</p>}
            </div>
          </div>
        )}

        {talk && !offer ? (
          <div className="space-y-4">
            <p className="text-muted-foreground">{t("vc.questions.hint", { range: Math.round((NEGOTIATION.max - 1) * 100) })}</p>
            {talk.questions.map((q, i) => (
              <div key={i} className="space-y-1">
                <Label htmlFor={`pitch-answer-${i}`}>{t("vc.questions.question", { n: i + 1, text: q })}</Label>
                <Textarea id={`pitch-answer-${i}`} rows={3} value={answers[i]} placeholder={t("vc.questions.answerPlaceholder")}
                  onChange={e => setAnswers(answers.map((a, k) => k === i ? e.target.value.slice(0, 1500) : a))} />
              </div>
            ))}
            <Button onClick={submit} disabled={busy || answers.some(a => a.trim().length < 10)} className="w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}{t("vc.questions.submit")}
            </Button>
          </div>
        ) : (
          <>
            <dl className="space-y-1 rounded-md bg-muted/20 p-3">
              {([
                ["value", money(v.value)], ["prospects", money(v.prospects)],
                ...(Math.abs(factor - 1) > 0.004 ? [["trust", `× ${factor.toFixed(2)}`]] : []),
                ...(offer ? [["talk", `× ${multiplier.toFixed(2)}`]] : []),
              ] as [string, string][]).map(([k, amount]) => (
                <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{t(`vc.price.${k}`)}</dt><dd className="font-mono whitespace-nowrap">{amount}</dd></div>
              ))}
              <div className="flex justify-between gap-2 border-t border-border pt-1 font-bold">
                <dt>{t("vc.price.cash", { pct: share })}</dt><dd className="font-mono whitespace-nowrap">{money(cash)}</dd>
              </div>
            </dl>
            <p>{goal ? t("vc.firstGoal", { year: goal.year, goal: t(`investors.goals.${goal.kind}`, { target: goalValue(goal.kind, goal.target) }) })
              : t("investors.goalLater", { goal: t(`investors.kind.${goalKindOf(investor)}`) })}</p>
            {equityGivenAway(gameState.vcRounds) + share > 50 && <p className="text-yellow-300">{t("vc.majorityWarning")}</p>}
            <div className="flex flex-wrap gap-2">
              <ConfirmButton
                disabled={busy} className="h-auto min-h-[44px] whitespace-normal"
                question={t("vc.question", { name: vcById(investor).name, pct: share, amount: money(cash) })}
                consequence={t("vc.consequence", { name: vcById(investor).name, left: Math.round(100 - equityGivenAway(gameState.vcRounds) - share) })}
                action={t("vc.confirm")}
                onConfirm={accept}
              >{t("vc.accept", { amount: money(cash), pct: share })}</ConfirmButton>
              {offer && <Button variant="outline" onClick={decline}>{t("vc.decline")}</Button>}
            </div>
            {!offer && (
              <div className="space-y-2 border-t border-border pt-4">
                <Label htmlFor="pitch-use">{t("vc.talk.title", { range: Math.round((NEGOTIATION.max - 1) * 100) })}</Label>
                <Textarea id="pitch-use" rows={2} value={useOfFunds} disabled={busy} onChange={e => setUseOfFunds(e.target.value.slice(0, 500))} placeholder={t("vc.talk.placeholder")} />
                <Button variant="outline" onClick={start} disabled={busy || useOfFunds.trim().length < 20}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}{t("vc.talk.start")}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
