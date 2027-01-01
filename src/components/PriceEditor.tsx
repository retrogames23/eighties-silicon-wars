// Verkaufspreis eines Geräts, jedes Quartal änderbar — mit Kosten und Empfehlung.

import { formatCurrency } from "@/lib/formatters";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "react-i18next";
import { EconomyModel } from "@/components/EconomyModel";
import type { ComputerModel } from "@/types/ComputerModel";
import { priceHikeAnger } from "@/lib/game/Market";
import { parsePrice, priceGuide } from "@/lib/game/ModelFactory";

interface Props {
  model: ComputerModel;
  year: number;
  quarter: number;
  /** Heutiger Teilepreis gegenüber Liste. */
  costFactor?: number;
  onChange: (price: number) => void;
}

export const PriceEditor = ({ model, year, quarter, costFactor, onChange }: Props) => {
  const { t } = useTranslation("ui");
  const [draft, setDraft] = useState(String(model.price));
  useEffect(() => setDraft(String(model.price)), [model.price]);

  const { breakEven, recommended } = priceGuide(model, year, quarter, costFactor);
  const price = parsePrice(draft);
  const anger = price === null ? 0 : Math.round(priceHikeAnger(model.lastQuarterPrice, price));
  const money = formatCurrency;
  const id = `price-${model.id}`;

  return (
    <form
      className="mb-4 space-y-1 text-sm"
      onSubmit={e => { e.preventDefault(); if (price !== null) onChange(price); }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-muted-foreground">{t("price.label")}</label>
        <Input id={id} type="number" inputMode="numeric" min={1} step={1} value={draft} onChange={e => setDraft(e.target.value)} className="h-11 w-28 font-mono md:h-9" />
        <Button type="submit" size="sm" variant="outline" disabled={price === null || price === model.price}>{t("price.apply")}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={recommended === model.price} onClick={() => onChange(recommended)}>
          {t("price.recommended", { price: money(recommended) })}
        </Button>
      </div>
      <p className={price !== null && price < breakEven ? "text-red-400" : "text-muted-foreground"}>
        {price !== null && price < breakEven
          ? t("price.belowCost", { loss: money((breakEven - price) * (1 - EconomyModel.ADMIN_SHARE)) })
          : t("price.hint", { breakEven: money(breakEven) })}
      </p>
      {anger > 0 && <p className="text-amber">{t("price.bigHike", { points: anger })}</p>}
    </form>
  );
};
