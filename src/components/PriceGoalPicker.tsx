import { useTranslation } from "react-i18next";
import { Why } from "@/components/desk/List";
import { formatCurrency } from "@/lib/formatters";
import { imageLevel, missingFinesse, type MarketDevice } from "@/lib/game/Market";
import { PRICE_GOALS, type GoalPrice, type PriceGoal } from "@/lib/game/PriceGoals";

interface Props {
  offers: Record<PriceGoal, GoalPrice>;
  /** Ohne Ziel ist der Preis von Hand gesetzt. */
  goal?: PriceGoal;
  onGoal: (goal: PriceGoal) => void;
  device: Omit<MarketDevice, "price">;
  year: number;
  quarter: number;
  image?: number;
}

/** Drei Ziele für den Preis, jedes mit Preis, Absatz und Gewinn auf dem heutigen Markt. */
export const PriceGoalPicker = ({ offers, goal, onGoal, device, year, quarter, image }: Props) => {
  const { t } = useTranslation("ui");
  const lacks = missingFinesse(device, year, quarter);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-medium">{t("price.goals.title")}</legend>
      <div className="divide-y overflow-hidden rounded-lg border">
        {PRICE_GOALS.map(g => (
          <button
            key={g} type="button" aria-pressed={goal === g} onClick={() => onGoal(g)}
            className={`flex min-h-[64px] w-full items-center gap-3 border-l-4 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${goal === g ? "border-l-primary bg-primary/15" : "border-l-transparent hover:bg-muted/50"}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t(`price.goals.${g}.name`)}</span>
              <span className="block text-xs text-muted-foreground">{t(`price.goals.${g}.text`)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-semibold">{formatCurrency(offers[g].price)}</span>
              <span className="block text-xs text-muted-foreground">{t("price.goals.units", { count: offers[g].units })}</span>
              <span className="block text-xs text-muted-foreground">{t("price.goals.gain", { amount: formatCurrency(Math.round(offers[g].profit / 1000) * 1000) })}</span>
            </span>
          </button>
        ))}
      </div>
      {goal === "premium" && lacks.length > 0 && <p className="text-sm text-amber">{t(`price.goals.lacks.${lacks.length > 1 ? "both" : lacks[0]}`)}</p>}
      <Why>
        <p>{t("price.goals.lead")}</p>
        <p className="mt-2">{t("price.goals.image", { level: t(`price.goals.level.${imageLevel(image)}`) })}. {t("price.goals.imageHint")}</p>
      </Why>
    </fieldset>
  );
};
