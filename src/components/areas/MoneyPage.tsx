import { Banknote, HandCoins, Handshake, Landmark } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Figures, Row, Section } from "@/components/desk/List";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/formatters";
import { loanOffer } from "@/lib/game/Desk";
import { equityGivenAway, investorOf, shareholders, stakeOf, trustOf } from "@/lib/game/Shareholders";
import { formatters } from "@/lib/i18n";
import { vcById } from "@/lib/vcCharacters";
import { LoanService } from "@/services/LoanService";

export const MoneyPage = () => {
  const { t } = useTranslation(["desk", "financing"]);
  const { game, forecast, open } = useGame();
  const debt = LoanService.outstandingDebt(game.loans);
  const offer = loanOffer(game);
  const credit = forecast?.production.credit;
  const talking = (game.vcRounds ?? []).some(r => r.status === "in_progress" && r.negotiated_valuation_multiplier !== null
    && r.game_year === game.year && r.game_quarter === game.quarter);
  return (
    <>
      <Figures items={[
        [t("financing:stats.outstandingDebt"), formatCurrency(debt)],
        [t("financing:stats.founderRemaining"), formatPercent(100 - equityGivenAway(game.vcRounds))],
      ]} />
      <Section title={t("desk:money.borrow")}>
        {credit && (
          <Row
            icon={Banknote} title={t("financing:operating.title")} onClick={() => open({ kind: "credit" })}
            detail={t(game.operatingCredit ? "desk:money.creditOn" : credit.limit > 0 ? "desk:money.creditOff" : "desk:money.creditNone")}
            value={credit.limit > 0 ? t("desk:money.creditLimit", { limit: formatCompactCurrency(credit.limit) }) : undefined}
          />
        )}
        <Row
          icon={Landmark} title={t("financing:tabs.loan")} onClick={() => open({ kind: "loan" })}
          detail={offer.eligible ? t("desk:money.loanOffer", { rate: formatters.number(Math.round(offer.annualRate * 1000) / 10) })
            : offer.reasons.map(r => t(`financing:loan.refusals.${r}`))[0] ?? t("financing:loan.reasonFallback")}
          value={offer.eligible ? t("desk:money.loanMax", { max: formatCompactCurrency(offer.maxPrincipal) }) : undefined}
        />
        {LoanService.active(game.loans).map(l => (
          <Row
            key={l.id} title={t("desk:money.running", { principal: formatCompactCurrency(l.principal) })} warning={l.consecutive_defaults > 0}
            detail={l.consecutive_defaults > 0 ? t("desk:money.late", { count: l.consecutive_defaults })
              : t("desk:money.runningDetail", { paid: l.quarters_paid, total: l.quarters_total })}
            value={t("desk:money.left", { amount: formatCompactCurrency(l.outstanding_balance) })} note={t("desk:money.runningRate", { amount: formatCurrency(l.quarterly_payment) })}
          />
        ))}
      </Section>
      <Section title={t("desk:money.investors")}>
        {shareholders(game.vcRounds).map(r => (
          <Row
            key={r.id} icon={Handshake} title={vcById(investorOf(r)).name} onClick={() => open({ kind: "investor", id: r.id })}
            detail={t("desk:money.trust", { trust: trustOf(r) })} value={formatPercent(stakeOf(r))}
          />
        ))}
        <Row icon={HandCoins} title={t("desk:money.newInvestor")} onClick={() => open({ kind: "pitch" })} detail={t(talking ? "desk:money.offerOpen" : "desk:money.newInvestorDetail")} />
      </Section>
    </>
  );
};
