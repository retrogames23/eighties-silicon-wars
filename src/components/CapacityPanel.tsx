// Fertigung: Auslastung in diesem Quartal, Plätze fürs nächste, eigene Montagelinien.

import { ConfirmButton } from "@/components/ConfirmButton";
import { formatCurrency } from "@/lib/formatters";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Factory } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Forecast } from "@/lib/game/Forecast";
import {
  cancelLine, canOrderLine, CONTRACT_SURCHARGE, closeLine, FREE_SLOTS, LINE, lineCost, lineUpkeep, orderLine, reservationCost, slotFee, withBooking,
} from "@/lib/game/Capacity";
import { investorsApprove } from "@/lib/game/Shareholders";
import type { GameState } from "@/lib/game/NewGame";
import { parseQuantity } from "@/lib/game/Production";

interface Props {
  gameState: GameState;
  plan: Forecast["capacity"];
  onChange: (update: (g: GameState) => GameState) => void;
}

export const CapacityPanel = ({ gameState, plan, onChange }: Props) => {
  const { t, i18n } = useTranslation("ui");
  const [draft, setDraft] = useState(String(plan.booking));
  useEffect(() => setDraft(String(plan.booking)), [plan.booking]);

  const count = (n: number) => Math.round(n).toLocaleString(i18n.language);
  const money = formatCurrency;
  const slots = parseQuantity(draft);
  const valid = slots !== null && slots >= FREE_SLOTS && slots <= plan.limit;
  const { now, cost } = plan;
  const { year } = gameState;
  const automatic = gameState.capacityPlan === undefined;
  const nextYear = gameState.quarter === 4 ? year + 1 : year;

  return (
    <Card className="retro-border bg-card/50 backdrop-blur-sm p-6 text-sm space-y-4">
      <div>
        <h3 className="text-lg font-bold text-primary neon-text flex items-center gap-2"><Factory className="w-5 h-5" />{t("capacity.title")}</h3>
        <p className="text-muted-foreground">{t("capacity.intro")}</p>
      </div>

      <div className="space-y-1">
        <div className="flex flex-wrap justify-between gap-2">
          <span>{t("capacity.used", { used: count(plan.used), units: count(plan.units) })}</span>
          <span className="text-muted-foreground">
            {t("capacity.split", { contract: count(now.contract), own: count(plan.units - now.contract) })}
          </span>
        </div>
        <Progress value={Math.min(100, plan.used / Math.max(1, plan.units) * 100)} className="h-2" />
        {plan.ordered > plan.units && <p className="text-red-400">{t("capacity.short", { units: count(plan.ordered - plan.units) })}</p>}
        <p className="text-muted-foreground">
          {cost.total === 0 ? t("capacity.free", { units: count(FREE_SLOTS) })
            : t("capacity.cost", { total: money(cost.total), reservation: money(cost.reservation), upkeep: money(cost.upkeep), construction: money(cost.construction) })}
        </p>
      </div>

      <form className="space-y-1" onSubmit={e => { e.preventDefault(); if (valid) onChange(g => withBooking(g, slots)); }}>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="capacity-booking">{t("capacity.next")}</label>
          <Input
            id="capacity-booking" type="number" inputMode="numeric" min={FREE_SLOTS} max={plan.limit} step={1} value={draft}
            onChange={e => setDraft(e.target.value)} className="h-11 w-28 font-mono md:h-9"
          />
          <Button type="submit" size="sm" variant="outline" disabled={!valid || slots === plan.booking}>{t("capacity.book")}</Button>
          <Button type="button" size="sm" variant="ghost" disabled={automatic} onClick={() => onChange(g => withBooking(g, null))}>
            {t("production.recommended", { units: count(plan.recommended) })}
          </Button>
        </div>
        <p className="text-muted-foreground">
          {t("capacity.nextCost", { cost: money(reservationCost(slots ?? plan.booking, nextYear)), fee: money(slotFee(nextYear)), free: count(FREE_SLOTS) })}{" "}
          {t("capacity.range", { min: count(FREE_SLOTS), max: count(plan.limit) })}
        </p>
        <p className="text-muted-foreground">{t(automatic ? "capacity.automatic" : "capacity.manual")}</p>
      </form>

      <div className="space-y-1 border-t border-border pt-3">
        <div className="font-semibold">{t("capacity.lines", { lines: count(now.lines) })}</div>
        <p className="text-muted-foreground">
          {t("capacity.lineInfo", {
            units: count(LINE.units), cost: money(lineCost(year)), quarters: LINE.buildQuarters, upkeep: money(lineUpkeep(year)),
            surcharge: Math.round(CONTRACT_SURCHARGE * 100),
          })}
        </p>
        <p className={plan.payback === null ? "text-yellow-300" : "text-neon-green"}>
          {plan.payback === null ? t("capacity.noPayback") : t("capacity.payback", { quarters: plan.payback })}
        </p>
        {now.building.length > 0 && (
          <p className="text-neon-cyan">{t("capacity.building", { list: now.building.map(q => t("capacity.buildingItem", { quarters: q })).join(", ") })}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={!canOrderLine(gameState)} onClick={() => onChange(orderLine)}>
            {t(canOrderLine(gameState) ? "capacity.build" : investorsApprove(gameState.vcRounds) ? "capacity.tooExpensive" : "capacity.refused", { cost: money(lineCost(year)) })}
          </Button>
          {now.building.includes(LINE.buildQuarters) && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(cancelLine)}>{t("capacity.cancel")}</Button>
          )}
          {now.lines > 0 && (
            <ConfirmButton
              type="button" size="sm" variant="ghost" className="text-red-400" destructive
              question={t("capacity.closeQuestion")}
              consequence={t("capacity.closeConsequence", { units: count(LINE.units), cost: money(lineCost(year)) })}
              action={t("capacity.closeAction")}
              onConfirm={() => onChange(closeLine)}
            >{t("capacity.close")}</ConfirmButton>
          )}
        </div>
      </div>
    </Card>
  );
};
