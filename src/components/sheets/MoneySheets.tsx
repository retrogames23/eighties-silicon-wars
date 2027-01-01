import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Facts, Why } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { Stepper } from "@/components/desk/Stepper";
import { Investor, MajorityNote } from "@/components/InvestorsCard";
import { InvestorHero } from "@/components/scene/InvestorHero";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { formatCurrency } from "@/lib/formatters";
import { loanOffer, takeLoan } from "@/lib/game/Desk";
import { buyBack, buybackCost, buybackPremium } from "@/lib/game/Investors";
import { ACTIVE_STAKE, investorOf, shareholders, stakeOf } from "@/lib/game/Shareholders";
import { niceStep } from "@/lib/game/steps";
import { formatters } from "@/lib/i18n";
import { LoanService } from "@/services/LoanService";
import { calcQuarterlyAnnuity, MIN_LOAN } from "@/types/financing";

/** 0,085 → „8,5“. Das Prozentzeichen steht im Text. */
const rate = (annual: number) => formatters.number(Math.round(annual * 1000) / 10);

export const CreditSheet = () => {
  const { t } = useTranslation(["financing", "desk"]);
  const { game, forecast, decide } = useGame();
  if (!forecast) return null;
  const { credit } = forecast.production;
  const active = !!game.operatingCredit;
  return (
    <Sheet title={t("financing:operating.title")} decides>
      <Facts rows={[
        [t("financing:operating.limit"), formatCurrency(credit.limit)],
        [t("financing:operating.rate"), t("financing:loan.ratePa", { rate: rate(credit.rate) })],
        active && [t("financing:operating.drawn"), t("financing:operating.drawnValue", { amount: formatCurrency(credit.drawn), interest: formatCurrency(credit.interest) })],
      ]} />
      <Button
        className="h-12 md:h-11 w-full" variant={active ? "outline" : "default"}
        onClick={() => decide({ key: "credit", text: active ? "creditOff" : "creditOn" }, g => ({ ...g, operatingCredit: !active }))}
      >{t(active ? "financing:operating.stop" : "financing:operating.start")}</Button>
      <Why><p>{t("financing:operating.intro")}</p></Why>
    </Sheet>
  );
};

export const LoanSheet = () => {
  const { t } = useTranslation(["financing", "desk"]);
  const { game, decide, close } = useGame();
  const { company, year, quarter } = game;
  const offer = loanOffer(game);
  const [wanted, setWanted] = useState(() => Math.round(offer.maxPrincipal / 20_000) * 10_000);
  const [term, setTerm] = useState(12);
  const amount = Math.min(offer.maxPrincipal, Math.max(MIN_LOAN, wanted));
  const payment = calcQuarterlyAnnuity(amount, offer.annualRate, term);

  const take = () => {
    decide(
      { key: "loan", text: "loan" },
      g => takeLoan(g, LoanService.create({ principal: amount, annualRate: offer.annualRate, quartersTotal: term, year, quarter })),
      t("financing:loan.toast.takenDesc", { amount: formatCurrency(amount), rate: rate(offer.annualRate) }),
    );
    close();
  };

  return (
    <Sheet title={t("financing:tabs.loan")} hint={t("desk:money.loanOffer", { rate: rate(offer.annualRate) })} decides={offer.eligible}>
      {!offer.eligible ? (
        <p className="text-amber">{t("financing:loan.notEligible", { reason: offer.reasons.map(r => t(`financing:loan.refusals.${r}`)).join(" · ") || t("financing:loan.reasonFallback") })}</p>
      ) : (
        <>
          <Stepper label={t("desk:money.amount")} money value={amount} min={MIN_LOAN} max={offer.maxPrincipal} step={Math.max(10_000, niceStep(amount))} onChange={setWanted} />
          <div>
            <p className="mb-2 font-medium">{t("financing:loan.term")}</p>
            <div className="grid grid-cols-3 gap-2">
              {offer.quartersOptions.map(q => (
                <Button key={q} className="h-12 md:h-11 px-2" variant={term === q ? "default" : "outline"} aria-pressed={term === q} onClick={() => setTerm(q)}>{t("financing:loan.termOption", { q })}</Button>
              ))}
            </div>
          </div>
          <Facts rows={[
            [t("financing:loan.quarterlyPayment"), formatCurrency(payment)],
            [t("financing:loan.totalPayback"), formatCurrency(payment * term)],
            [t("financing:loan.totalInterest"), formatCurrency(payment * term - amount)],
          ]} />
          <Button className="h-12 md:h-11 w-full text-base" onClick={take}>{t("financing:loan.take")}</Button>
        </>
      )}
      <Why>
        <Facts rows={[
          [t("financing:loan.rateLabel", { reputation: Math.round(company.reputation) }), t("financing:loan.ratePa", { rate: rate(offer.annualRate) })],
          [t("financing:loan.avgQuarterlyRevenue"), formatCurrency(offer.avgQuarterlyRevenue)],
          [t("financing:loan.maxPrincipal"), formatCurrency(offer.maxPrincipal)],
        ]} />
      </Why>
    </Sheet>
  );
};

export const InvestorSheet = ({ id }: { id: string }) => {
  const { t, i18n } = useTranslation(["financing", "desk"]);
  const { game, decide } = useGame();
  const [wanted, setWanted] = useState(1);
  const round = shareholders(game.vcRounds).find(r => r.id === id);
  // Ist der letzte Anteil zurückgekauft, bleibt nur der Weg zurück.
  if (!round) return <Sheet title={t("desk:money.investors")} decides><p>{t("desk:done.buyBack")}.</p></Sheet>;
  const stake = stakeOf(round), points = Math.min(wanted, stake);
  const cost = buybackCost(game, round, points);
  const affordable = cost <= game.company.cash;
  const percent = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  return (
    <Sheet title={t(`financing:cast.${investorOf(round)}.name`)} hero={<InvestorHero id={investorOf(round)} />} decides>
      <MajorityNote rounds={game.vcRounds} />
      <Investor round={round} gameState={game} portrait={false} />
      <section className="space-y-2 border-t pt-4">
        {stake <= 1 ? <h3 className="font-semibold">{t("desk:money.buyBack")}</h3>
          : <Stepper label={t("desk:money.buyBack")} value={Math.ceil(points)} min={1} max={Math.ceil(stake)} step={1} onChange={setWanted} />}
        <p className="text-muted-foreground">{t("financing:investors.consequence", { name: t(`financing:cast.${investorOf(round)}.name`), left: percent(stake - points) })}</p>
        {stake - points < ACTIVE_STAKE && stake >= ACTIVE_STAKE && <p className="text-amber">{t("financing:investors.losesHelp", { min: ACTIVE_STAKE })}</p>}
        <Button variant="outline" className="h-auto min-h-12 w-full whitespace-normal" disabled={!affordable} onClick={() => decide({ key: `buyBack:${id}`, text: "buyBack" }, g => buyBack(g, id, points))}>
          {affordable ? t("desk:money.buyBackButton", { cost: formatCurrency(cost) }) : t("financing:investors.tooExpensive")}
        </Button>
        <Why><p>{t("desk:money.buyBackCost", { cost: formatCurrency(cost), premium: Math.round((buybackPremium(round) - 1) * 100) })}</p></Why>
      </section>
    </Sheet>
  );
};
