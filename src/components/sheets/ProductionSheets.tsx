// Fertigung, Bauteile und Produktfamilien: Regeln, die erst mit dem Erfolg wichtig werden.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Facts, Part, Why } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { Stepper } from "@/components/desk/Stepper";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useGame } from "@/hooks/useGame";
import { formatCurrency, formatSignedPercent } from "@/lib/formatters";
import {
  cancelLine, canOrderLine, closeLine, CONTRACT_SURCHARGE, FREE_SLOTS, LINE, lineCost, lineUpkeep, orderLine, reservationCost, slotFee, withBooking,
} from "@/lib/game/Capacity";
import { shows } from "@/lib/game/Desk";
import { familyOutlook } from "@/lib/game/Family";
import { usualBuyers } from "@/lib/game/Market";
import { investorsApprove } from "@/lib/game/Shareholders";
import { niceStep } from "@/lib/game/steps";
import { CONTRACT_QUARTERS, MIN_CONTRACT, SHORTFALL_RATE } from "@/lib/game/Supply";
import { formatters } from "@/lib/i18n";

const whole = (n: number) => formatters.number(Math.round(n));

export const CapacitySheet = () => {
  const { t } = useTranslation(["desk", "ui"]);
  const { game, forecast, decide } = useGame();
  if (!forecast) return null;
  const plan = forecast.capacity, { now, cost } = plan;
  const booking = game.capacityPlan ?? plan.recommended;
  const nextYear = game.quarter === 4 ? game.year + 1 : game.year;
  const book = (slots: number | null) => decide({ key: "booking", text: "booking" }, g => withBooking(g, slots));
  const canOrder = canOrderLine(game);

  return (
    <Sheet title={t("ui:capacity.title")} hint={t("ui:capacity.intro")} decides>
      <div className="space-y-1.5">
        <p>{t("ui:capacity.used", { used: whole(plan.used), units: whole(plan.units) })}</p>
        <Progress value={Math.min(100, plan.used / Math.max(1, plan.units) * 100)} className="h-2" />
        {plan.ordered > plan.units && <p className="text-destructive">{t("ui:capacity.short", { units: whole(plan.ordered - plan.units) })}</p>}
      </div>
      <div className="space-y-1.5">
        <Stepper
          label={t("ui:capacity.next")} value={booking} min={FREE_SLOTS} max={plan.limit} step={niceStep(Math.max(booking, plan.recommended))} onChange={book}
          advice={{ text: t("desk:recommended", { value: whole(plan.recommended) }), active: game.capacityPlan === undefined, onAccept: () => book(null) }}
        />
        <p className="text-muted-foreground">
          {booking <= FREE_SLOTS ? t("ui:capacity.free", { units: whole(FREE_SLOTS) })
            : t("ui:capacity.nextCost", { cost: formatCurrency(reservationCost(booking, nextYear)), fee: formatCurrency(slotFee(nextYear)), free: whole(FREE_SLOTS) })}
        </p>
      </div>
      <Why>
        <p>{t("ui:capacity.range", { min: whole(FREE_SLOTS), max: whole(plan.limit) })}</p>
        <p>{t(game.capacityPlan === undefined ? "ui:capacity.automatic" : "ui:capacity.manual")}</p>
        <p>{t("ui:capacity.split", { contract: whole(now.contract), own: whole(plan.units - now.contract) })}</p>
        {cost.total > 0 && <p>{t("ui:capacity.cost", { total: formatCurrency(cost.total), reservation: formatCurrency(cost.reservation), upkeep: formatCurrency(cost.upkeep), construction: formatCurrency(cost.construction) })}</p>}
      </Why>

      {shows.lines(game, forecast) && (
        <Part title={t("ui:capacity.lines", { lines: whole(now.lines) })}>
          <p className={plan.payback === null ? "text-amber" : "text-primary"}>
            {plan.payback === null ? t("ui:capacity.noPayback") : t("ui:capacity.payback", { quarters: plan.payback })}
          </p>
          {now.building.length > 0 && <p>{t("ui:capacity.building", { list: now.building.map(q => t("ui:capacity.buildingItem", { quarters: q })).join(", ") })}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-12 md:h-11" disabled={!canOrder} onClick={() => decide({ key: "line", text: "line" }, orderLine)}>
              {t(canOrder ? "ui:capacity.build" : investorsApprove(game.vcRounds) ? "ui:capacity.tooExpensive" : "ui:capacity.refused", { cost: formatCurrency(lineCost(game.year)) })}
            </Button>
            {now.building.includes(LINE.buildQuarters) && (
              <Button variant="ghost" className="h-12 md:h-11" onClick={() => decide({ key: "line", text: "cancelLine" }, cancelLine)}>{t("ui:capacity.cancel")}</Button>
            )}
            {now.lines > 0 && (
              <Button variant="ghost" className="h-12 md:h-11 text-destructive" onClick={() => decide({ key: "closeLine", text: "closeLine" }, closeLine)}>{t("ui:capacity.close")}</Button>
            )}
          </div>
          <Why><p>{t("ui:capacity.lineInfo", {
            units: whole(LINE.units), cost: formatCurrency(lineCost(game.year)), quarters: LINE.buildQuarters, upkeep: formatCurrency(lineUpkeep(game.year)),
            surcharge: Math.round(CONTRACT_SURCHARGE * 100),
          })}</p></Why>
        </Part>
      )}
    </Sheet>
  );
};

export const SupplySheet = () => {
  const { t } = useTranslation(["desk", "ui"]);
  const { game, forecast, decide } = useGame();
  const [draft, setDraft] = useState<number | null>(null);
  if (!forecast) return null;
  const plan = forecast.supply, { contract, market, offer } = plan;
  const signed = game.supplyPlan ?? null;
  const units = signed ?? Math.min(plan.limit, Math.max(MIN_CONTRACT, draft ?? (plan.recommended || MIN_CONTRACT)));
  const versusList = (index: number) =>
    Math.round((index - 1) * 100) === 0 ? t("ui:supply.list") : t("ui:supply.versusList", { value: formatSignedPercent(index - 1) });
  const sign = (supplyPlan: number | undefined) =>
    decide({ key: "supply", text: supplyPlan === undefined ? "supplyOff" : "supply" }, g => ({ ...g, supplyPlan }));
  // Ein geschlossener Vertrag folgt den Tasten, sonst wartet die Menge auf die Unterschrift.
  const change = signed === null ? setDraft : sign;

  return (
    <Sheet title={t("ui:supply.title")} hint={t("ui:supply.intro")} decides>
      <div className="space-y-1.5">
        <p>{t("ui:supply.spot", { value: versusList(market.index) })}</p>
        {market.warning !== null && <p className="text-amber">{t("ui:supply.warning", { rise: Math.round((market.warning - 1) * 100) })}</p>}
        {market.share < 1 && <p className="text-amber">{t("ui:supply.shortage", { units: whole(plan.available) })}</p>}
        {contract ? (
          <p className="text-primary">{t("ui:supply.running", { units: whole(contract.units), value: versusList(contract.index) })} {t("ui:supply.left", { count: contract.quartersLeft })}</p>
        ) : <p className="text-muted-foreground">{t("ui:supply.none")}</p>}
        {plan.shortfall > 0 && <p className="text-destructive">{t("ui:supply.shortfall", { cost: formatCurrency(plan.shortfall) })}</p>}
      </div>

      <Part title={t("ui:supply.offer", { value: versusList(offer) })}>
        {plan.canSign ? (
          <>
            <p className={plan.advice ? "text-primary" : "text-muted-foreground"}>{t(`ui:supply.advice.${plan.advice ?? "none"}`)}</p>
            <Stepper
              label={t("ui:supply.units")} value={units} min={MIN_CONTRACT} max={plan.limit} step={niceStep(units)} onChange={change}
              advice={plan.recommended > 0 ? { text: t("desk:recommended", { value: whole(plan.recommended) }), active: units === plan.recommended, onAccept: () => change(plan.recommended) } : undefined}
            />
            {signed === null
              ? <Button className="h-12 md:h-11 w-full" onClick={() => sign(units)}>{t("ui:supply.sign")}</Button>
              : <>
                <p className="text-primary">{t("ui:supply.signed", { units: whole(signed) })}</p>
                <Button variant="outline" className="h-12 md:h-11 w-full" onClick={() => sign(undefined)}>{t("ui:supply.withdraw")}</Button>
              </>}
            <Why>
              <p>{t("ui:supply.offerInfo", { quarters: CONTRACT_QUARTERS, rate: Math.round(SHORTFALL_RATE * 100) })}</p>
              <p>{t("ui:supply.range", { min: whole(MIN_CONTRACT), max: whole(plan.limit) })} {t("ui:supply.risk", { cost: formatCurrency(units * plan.material * offer * SHORTFALL_RATE) })}</p>
            </Why>
          </>
        ) : <p className="text-muted-foreground">{t(contract ? "ui:supply.bound" : "ui:supply.noDevice")}</p>}
      </Part>
    </Sheet>
  );
};

export const FamiliesSheet = () => {
  const { t, i18n } = useTranslation(["desk", "ui"]);
  const { game, open } = useGame();
  const families = familyOutlook(game.models, game.owners, usualBuyers(game.year, game.quarter), game.year, game.quarter);
  const share = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  return (
    <Sheet title={t("ui:family.title")} hint={t("ui:family.intro")}>
      {families.length === 0 && <p className="text-muted-foreground">{t("ui:family.empty")}</p>}
      {families.map(f => (
        <Part key={f.id} title={f.name}>
          <p className={f.total >= 0 ? "text-primary" : "text-amber"}>{t(f.total >= 0 ? "ui:family.advice.continue" : "ui:family.advice.stop")}</p>
          <Facts rows={[
            [t("ui:family.generation", { number: f.generation }), f.latest],
          ]} />
          <p>{t("ui:family.owners", { units: whole(f.owners), share: share.format(f.share * 100) })}</p>
          <p className="text-muted-foreground">{t("ui:family.effect", { loyalty: formatSignedPercent(f.loyalty), drag: formatSignedPercent(f.drag), total: formatSignedPercent(f.total) })}</p>
          <Button variant="outline" className="h-12 md:h-11 w-full" onClick={() => open({ kind: "workshop", family: f.id })}>{t("desk:devices.successor")}</Button>
        </Part>
      ))}
    </Sheet>
  );
};
