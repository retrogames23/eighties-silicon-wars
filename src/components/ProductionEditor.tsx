// Produktion eines Geräts für dieses Quartal: Menge, Kosten, Lager und was die Prognose dazu sagt.

import { ConfirmButton } from "@/components/ConfirmButton";
import { formatCurrency } from "@/lib/formatters";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "react-i18next";
import { rangeText } from "@/components/ForecastCard";
import type { Forecast } from "@/lib/game/Forecast";
import { clearanceValue, parseQuantity, STORAGE_RATE } from "@/lib/game/Production";
import type { ComputerModel } from "@/types/ComputerModel";

interface Props {
  model: ComputerModel;
  plan: Forecast["models"][number];
  limitedBy: Forecast["production"]["limitedBy"];
  /** null: wieder nach Empfehlung. */
  onChange: (quantity: number | null) => void;
  onClearStock: () => void;
}

export const ProductionEditor = ({ model, plan, limitedBy, onChange, onClearStock }: Props) => {
  const { t, i18n } = useTranslation("ui");
  const [draft, setDraft] = useState(String(plan.wanted));
  useEffect(() => setDraft(String(plan.wanted)), [plan.wanted]);

  const count = (n: number) => Math.round(n).toLocaleString(i18n.language);
  const money = formatCurrency;
  const quantity = parseQuantity(draft);
  const automatic = model.productionPlan === undefined;
  const clearance = clearanceValue([model]);
  const id = `production-${model.id}`;

  return (
    <form
      className="mb-4 space-y-1 text-sm"
      onSubmit={e => { e.preventDefault(); if (quantity !== null) onChange(quantity); }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-muted-foreground">{t("production.label")}</label>
        <Input id={id} type="number" inputMode="numeric" min={0} step={1} value={draft} onChange={e => setDraft(e.target.value)} className="h-11 w-28 font-mono md:h-9" />
        <Button type="submit" size="sm" variant="outline" disabled={quantity === null || quantity === plan.wanted}>{t("production.apply")}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={automatic} onClick={() => onChange(null)}>
          {t("production.recommended", { units: count(plan.recommended) })}
        </Button>
      </div>
      <p className="text-muted-foreground">
        {t("production.cost", { cost: money((quantity ?? 0) * plan.cost), each: money(plan.cost) })}{" "}
        {t(automatic ? "production.automatic" : "production.manual")}
      </p>
      {plan.produced < plan.wanted && <p className="text-red-400">{t(`production.limitedBy.${limitedBy ?? "cash"}`, { units: count(plan.produced) })}</p>}
      {plan.missed.high > 0 && <p className="text-yellow-300">{t("production.missed", { units: rangeText(plan.missed, count) })}</p>}
      {plan.left.high > 0 && <p className="text-muted-foreground">{t("production.left", { units: rangeText(plan.left, count), rate: Math.round(STORAGE_RATE * 100) })}</p>}
      {plan.stock > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span>{t("production.stock", { units: count(plan.stock) })}</span>
          <ConfirmButton
            type="button" size="sm" variant="outline"
            question={t("production.clearQuestion", { units: count(plan.stock), amount: money(clearance) })}
            consequence={t("production.clearConsequence")}
            action={t("production.clearAction")}
            onConfirm={onClearStock}
          >{t("production.clear", { amount: money(clearance) })}</ConfirmButton>
        </div>
      )}
    </form>
  );
};
