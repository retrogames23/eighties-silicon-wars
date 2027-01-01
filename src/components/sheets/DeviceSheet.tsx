import { RefreshCw, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Facts, Why } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { Stepper } from "@/components/desk/Stepper";
import { PriceGoalPicker } from "@/components/PriceGoalPicker";
import { EconomyModel } from "@/components/EconomyModel";
import { rangeText } from "@/components/ForecastCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useGame } from "@/hooks/useGame";
import type { MarketDevice } from "@/lib/game/Market";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { nameOf } from "@/lib/game/Desk";
import { familyOf } from "@/lib/game/Family";
import { priceHikeAnger } from "@/lib/game/Market";
import { priceGuide, withPrice } from "@/lib/game/ModelFactory";
import { offersFor, withGoal, type PriceGoal } from "@/lib/game/PriceGoals";
import { promisedFor } from "@/lib/game/BigOrders";
import { clearanceValue, clearStock, discontinue, STORAGE_RATE, withProduction } from "@/lib/game/Production";
import { niceStep } from "@/lib/game/steps";
import { formatters } from "@/lib/i18n";

const whole = (n: number) => formatters.number(Math.round(n));

/** Ein Gerät: Preis, Menge und alles, was daran hängt. */
export const DeviceSheet = ({ id }: { id: string }) => {
  const { t } = useTranslation(["desk", "ui"]);
  const { game, forecast, decide, open, close } = useGame();
  const model = game.models.find(m => m.id === id);
  const offers = useMemo(() => model && model.status !== "discontinued" ? offersFor(game, model) : null, [game, model]);
  if (!model) return null;

  const name = nameOf(model);
  const plan = forecast?.models.find(m => m.id === id);
  const costFactor = forecast?.supply.costFactor;
  const { breakEven } = priceGuide(model, game.year, game.quarter, costFactor);
  const anger = Math.round(priceHikeAnger(model.lastQuarterPrice, model.price));
  const margin = (model.price - breakEven) * (1 - EconomyModel.ADMIN_SHARE);
  const automatic = model.productionPlan === undefined;
  const quantity = model.productionPlan ?? plan?.recommended ?? 0;
  const onSale = model.status === "released";
  const retired = model.status === "discontinued";
  const revenue = model.lifetimeRevenue ?? model.unitsSold * model.price;
  const profit = model.lifetimeProfit ?? revenue - model.developmentCost;

  const promised = promisedFor(game, id);

  const setPrice = (price: number) =>
    decide({ key: `price:${id}`, text: "price", params: { name } }, g => ({ ...g, models: withPrice(g.models, id, price) }));
  const setGoal = (goal: PriceGoal) =>
    decide({ key: `price:${id}`, text: "price", params: { name } }, g => withGoal(g, id, goal));
  const setQuantity = (units: number | null) =>
    decide({ key: `quantity:${id}`, text: "quantity", params: { name } }, g => ({ ...g, models: withProduction(g.models, id, units) }));

  return (
    <Sheet
      title={name} decides={!retired}
      hint={retired ? t("ui:development.status.discontinued") : onSale ? plan && t("desk:devices.effect", { units: rangeText(plan.units, whole) }) : t("desk:devices.nextQuarter")}
    >
      {model.status === "development" && (
        <Progress value={model.developmentProgress ?? 0} className="h-2" aria-label={t("ui:development.labels.developmentProgress")} />
      )}

      {offers && (
        <div className="space-y-1.5">
          <PriceGoalPicker offers={offers} goal={model.priceGoal} onGoal={setGoal} device={model as typeof model & MarketDevice} year={game.year} quarter={game.quarter} image={game.company.brandImage} />
          <Stepper
            label={t("ui:price.goals.manualPrice")} money value={model.price} min={1} max={99_999} step={niceStep(model.price, 0.015)} onChange={setPrice}
          />
          {!model.priceGoal && <p className="text-muted-foreground">{t("ui:price.goals.manual")}</p>}
          <p className={margin < 0 ? "text-destructive" : "text-muted-foreground"}>
            {margin < 0 ? t("ui:price.belowCost", { loss: formatCurrency(-margin) }) : t("desk:devices.margin", { amount: formatCurrency(margin) })}
          </p>
          {anger > 0 && <p className="text-amber">{t("ui:price.bigHike", { points: anger })}</p>}
        </div>
      )}

      {onSale && plan && (
        <div className="space-y-1.5">
          <Stepper
            label={t("desk:devices.quantity")} value={quantity} max={9_999_999} step={niceStep(Math.max(quantity, plan.units.expected))} onChange={setQuantity}
            advice={{ text: t("desk:recommended", { value: whole(plan.recommended) }), active: automatic, onAccept: () => setQuantity(null) }}
          />
          <p className="text-muted-foreground">
            {t("ui:production.cost", { cost: formatCurrency(quantity * plan.cost), each: formatCurrency(plan.cost) })}
            {!automatic && ` ${t("ui:production.manual")}`}
          </p>
          {forecast!.bigOrder?.device === name && <p>{t("desk:order.fromDevice", { units: whole(forecast!.bigOrder!.delivered), client: t(`desk:order.clients.${forecast!.bigOrder!.client}.name`) })}</p>}
          {plan.produced < plan.wanted && <p className="text-destructive">{t(`ui:production.limitedBy.${forecast!.production.limitedBy ?? "cash"}`, { units: whole(plan.produced) })}</p>}
          {plan.missed.high > 0 && <p className="text-amber">{t("ui:production.missed", { units: rangeText(plan.missed, whole) })}</p>}
          {plan.left.high > 0 && <p className="text-muted-foreground">{t("ui:production.left", { units: rangeText(plan.left, whole), rate: Math.round(STORAGE_RATE * 100) })}</p>}
        </div>
      )}

      {onSale && (model.stock ?? 0) > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <span>{t("desk:devices.stock")}: <b>{t("desk:devices.pieces", { units: whole(model.stock!) })}</b></span>
          <Button
            variant="outline" className="h-auto min-h-[44px] whitespace-normal"
            onClick={() => decide({ key: `stock:${id}`, text: "clearStock", params: { name } }, g => clearStock(g, id))}
          >{t("ui:production.clear", { amount: formatCurrency(clearanceValue([model])) })}</Button>
        </div>
      )}

      {model.status !== "development" && (
        <div className="grid gap-2 border-t pt-4 sm:grid-cols-2">
          <Button variant="outline" className="h-12 md:h-11" onClick={() => open({ kind: "workshop", family: familyOf(model) })}><RefreshCw />{t("desk:devices.successor")}</Button>
          {onSale && promised && <p className="text-amber sm:order-last sm:col-span-2">{t("desk:order.promised", { client: t(`desk:order.clients.${promised.client}.name`) })}</p>}
          {onSale && (
            <Button
              variant="outline" className="h-12 md:h-11 text-destructive"
              onClick={() => { decide({ key: `retire:${id}`, text: "discontinue", params: { name } }, g => discontinue(g, id), true); close(); }}
            ><Trash2 />{t("ui:development.actions.discontinue")}</Button>
          )}
        </div>
      )}

      <Why title={t("desk:devices.specs")}>
        <Facts rows={[
          [t("ui:development.components.cpu"), model.cpu],
          [t("ui:development.components.memory"), model.ram],
          !!model.gpu && [t("ui:development.components.graphics"), model.gpu],
          !!model.sound && [t("ui:development.components.sound"), model.sound],
          [t("ui:development.labels.developmentCost"), formatCurrency(model.developmentCost)],
          model.status !== "development" && [t("ui:development.labels.release"), formatters.quarter(model.releaseQuarter, model.releaseYear)],
          model.unitsSold > 0 && [t("ui:development.labels.unitsSold"), whole(model.unitsSold)],
          model.unitsSold > 0 && [t("ui:development.labels.revenue"), formatCurrency(revenue)],
          model.unitsSold > 0 && [t("desk:devices.profitSoFar"), formatCurrency(profit)],
          model.unitsSold > 0 && model.developmentCost > 0 && ["ROI", formatPercent(profit / model.developmentCost * 100)],
        ]} />
      </Why>
      {!retired && <Why><p>{t("ui:price.hint", { breakEven: formatCurrency(breakEven) })}</p></Why>}
    </Sheet>
  );
};
