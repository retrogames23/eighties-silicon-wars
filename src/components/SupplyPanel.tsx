// Bauteile: Tagespreis, laufender Liefervertrag und Angebot fürs nächste Jahr.

import { formatCurrency, formatSignedPercent } from "@/lib/formatters";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Cpu } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Forecast } from "@/lib/game/Forecast";
import type { GameState } from "@/lib/game/NewGame";
import { parseQuantity } from "@/lib/game/Production";
import { CONTRACT_QUARTERS, MIN_CONTRACT, SHORTFALL_RATE } from "@/lib/game/Supply";

interface Props {
  plan: Forecast["supply"];
  onChange: (update: (g: GameState) => GameState) => void;
}

export const SupplyPanel = ({ plan, onChange }: Props) => {
  const { t, i18n } = useTranslation("ui");
  const { contract, market, offer } = plan;
  const suggested = plan.signed ?? (plan.recommended || MIN_CONTRACT);
  const [draft, setDraft] = useState(String(suggested));
  useEffect(() => setDraft(String(suggested)), [suggested]);

  const count = (n: number) => Math.round(n).toLocaleString(i18n.language);
  const money = formatCurrency;
  /** Preis gegenüber Liste, z. B. „+4 % gegenüber Liste“. */
  const versusList = (index: number) => {
    const p = Math.round((index - 1) * 100);
    return p === 0 ? t("supply.list") : t("supply.versusList", { value: formatSignedPercent(index - 1) });
  };
  const units = parseQuantity(draft);
  const valid = units !== null && units >= MIN_CONTRACT && units <= plan.limit;
  const order = (supplyPlan: number | undefined) => onChange(g => ({ ...g, supplyPlan }));

  return (
    <Card className="retro-border bg-card/50 backdrop-blur-sm p-6 text-sm space-y-4">
      <div>
        <h3 className="text-lg font-bold text-primary neon-text flex items-center gap-2"><Cpu className="w-5 h-5" />{t("supply.title")}</h3>
        <p className="text-muted-foreground">{t("supply.intro")}</p>
      </div>

      <div className="space-y-1">
        <p>{t("supply.spot", { value: versusList(market.index) })}</p>
        {market.warning !== null && <p className="text-yellow-300">{t("supply.warning", { rise: Math.round((market.warning - 1) * 100) })}</p>}
        {market.share < 1 && <p className="text-yellow-300">{t("supply.shortage", { units: count(plan.available) })}</p>}
        {contract ? (
          <p className="text-neon-cyan">
            {t("supply.running", { units: count(contract.units), value: versusList(contract.index) })} {t("supply.left", { count: contract.quartersLeft })}
          </p>
        ) : <p className="text-muted-foreground">{t("supply.none")}</p>}
        {plan.shortfall > 0 && <p className="text-red-400">{t("supply.shortfall", { cost: money(plan.shortfall) })}</p>}
      </div>

      <div className="space-y-1 border-t border-border pt-3">
        <div className="font-semibold">{t("supply.offer", { value: versusList(offer) })}</div>
        {plan.canSign ? (
          <form className="space-y-1" onSubmit={e => { e.preventDefault(); if (valid) order(units); }}>
            <p className="text-muted-foreground">{t("supply.offerInfo", { quarters: CONTRACT_QUARTERS, rate: Math.round(SHORTFALL_RATE * 100) })}</p>
            <p className={plan.advice ? "text-neon-green" : "text-muted-foreground"}>{t(`supply.advice.${plan.advice ?? "none"}`)}</p>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="supply-units">{t("supply.units")}</label>
              <Input
                id="supply-units" type="number" inputMode="numeric" min={MIN_CONTRACT} max={plan.limit} step={1} value={draft}
                onChange={e => setDraft(e.target.value)} className="h-11 w-28 font-mono md:h-9"
              />
              <Button type="submit" size="sm" variant="outline" disabled={!valid || units === plan.signed}>{t("supply.sign")}</Button>
              {plan.recommended > 0 && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(String(plan.recommended))}>
                  {t("production.recommended", { units: count(plan.recommended) })}
                </Button>
              )}
              {plan.signed !== null && <Button type="button" size="sm" variant="ghost" onClick={() => order(undefined)}>{t("supply.withdraw")}</Button>}
            </div>
            <p className="text-muted-foreground">
              {t("supply.range", { min: count(MIN_CONTRACT), max: count(plan.limit) })}{" "}
              {t("supply.risk", { cost: money((units ?? 0) * plan.material * offer * SHORTFALL_RATE) })}
            </p>
            {plan.signed !== null && <p className="text-neon-cyan">{t("supply.signed", { units: count(plan.signed) })}</p>}
          </form>
        ) : <p className="text-muted-foreground">{t(contract ? "supply.bound" : "supply.noDevice")}</p>}
      </div>
    </Card>
  );
};
