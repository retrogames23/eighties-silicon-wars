// Verkaufspreis eines Geräts, jedes Quartal änderbar — mit Kosten und Empfehlung.

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "react-i18next";
import type { ComputerModel } from "@/types/ComputerModel";
import { parsePrice, priceGuide } from "@/lib/game/ModelFactory";

interface Props {
  model: ComputerModel;
  year: number;
  quarter: number;
  onChange: (price: number) => void;
}

export const PriceEditor = ({ model, year, quarter, onChange }: Props) => {
  const { t, i18n } = useTranslation("ui");
  const [draft, setDraft] = useState(String(model.price));
  useEffect(() => setDraft(String(model.price)), [model.price]);

  const { cost, recommended } = priceGuide(model, year, quarter);
  const price = parsePrice(draft);
  const money = (n: number) => `$${Math.round(n).toLocaleString(i18n.language)}`;
  const id = `price-${model.id}`;

  return (
    <form
      className="mb-4 space-y-1 text-sm"
      onSubmit={e => { e.preventDefault(); if (price !== null) onChange(price); }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-muted-foreground">{t("price.label")}</label>
        <Input id={id} type="number" min={1} step={1} value={draft} onChange={e => setDraft(e.target.value)} className="w-28 h-9 font-mono" />
        <Button type="submit" size="sm" variant="outline" disabled={price === null || price === model.price}>{t("price.apply")}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={recommended === model.price} onClick={() => onChange(recommended)}>
          {t("price.recommended", { price: money(recommended) })}
        </Button>
      </div>
      <p className={price !== null && price < cost ? "text-red-400" : "text-muted-foreground"}>
        {price !== null && price < cost
          ? t("price.belowCost", { loss: money(cost - price) })
          : t("price.hint", { cost: money(cost) })}
      </p>
    </form>
  );
};
