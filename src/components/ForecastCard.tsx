// Prognose fürs laufende Quartal.

import { formatCompactCurrency, formatSignedPercent } from "@/lib/formatters";
import { Card } from "@/components/ui/card";
import { AlertTriangle, LineChart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatters } from "@/lib/i18n";
import type { Forecast, Range } from "@/lib/game/Forecast";

export const rangeText = ({ low, high }: Range, format: (n: number) => string): string =>
  format(low) === format(high) ? format(low) : `${format(low)} – ${format(high)}`;


/** Namen der laufenden Krisen mit ihrer Wirkung. */
const crisisText = (f: Forecast, t: (key: string, options: Record<string, unknown>) => string): string => {
  const effects = [
    Math.round(f.crisisEffect.demand * 100) !== 0 && t("forecast.demand", { value: formatSignedPercent(f.crisisEffect.demand) }),
    Math.round(f.crisisEffect.parts * 100) !== 0 && t("forecast.parts", { value: formatSignedPercent(f.crisisEffect.parts) }),
    Math.round(f.crisisEffect.supply * 100) !== 0 && t("forecast.supply", {}),
  ].filter(Boolean).join(", ");
  return t("forecast.crisis", { names: `${f.crises.map(c => t(`crises.${c}`, {})).join(", ")} (${effects})` });
};

/** Gibt es etwas, das man vor dem Rundenende wissen muss? */
export const hasForecastAlert = (f: Forecast): boolean =>
  f.failure !== "none" || f.production.limitedBy !== null || f.crises.length > 0 || f.supply.market.warning !== null;

export const ForecastDetails = ({ forecast, wide = false }: { forecast: Forecast; wide?: boolean }) => {
  const { t } = useTranslation("reports");
  const money = formatCompactCurrency;
  const whole = (n: number) => formatters.number(Math.round(n));
  const fields: [string, Range, (n: number) => string][] = [
    ["units", forecast.units, whole], ["revenue", forecast.revenue, money],
    ["cashFlow", forecast.cashFlow, money], ["cash", forecast.cash, money],
  ];

  return (
    <div className="space-y-2 text-sm">
      <div className={`grid grid-cols-2 gap-3 ${wide ? "lg:grid-cols-4" : ""}`}>
        {fields.map(([key, range, format]) => (
          <div key={key}>
            <div className="text-muted-foreground text-xs">{t(`forecast.${key}`)}</div>
            <div className={`font-semibold ${range.low < 0 ? "text-red-400" : ""}`}>{rangeText(range, format)}</div>
          </div>
        ))}
      </div>
      {forecast.failure !== "none" && (
        <p className="text-red-400 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{t(`forecast.${forecast.failure}`)}</p>
      )}
      {forecast.production.limitedBy && (
        <p className="text-red-400 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{t(`forecast.limitedBy.${forecast.production.limitedBy}`)}</p>
      )}
      {forecast.production.cost > 0 && <p className="text-muted-foreground">{t("forecast.production", { cost: money(Math.round(forecast.production.cost)) })}</p>}
      {forecast.crises.length > 0 && <p className="text-yellow-300">{crisisText(forecast, t)}</p>}
      {forecast.supply.market.warning !== null && (
        <p className="text-yellow-300">{t("forecast.shortageAhead", { rise: Math.round((forecast.supply.market.warning - 1) * 100) })}</p>
      )}
      {forecast.models.length === 0 ? <p className="text-muted-foreground">{t("forecast.noDevice")}</p> : (
        <details>
          <summary className="cursor-pointer text-muted-foreground">{t("forecast.models")}</summary>
          {forecast.models.map(m => (
            <div key={m.id} className="flex justify-between gap-3"><span>{m.name}</span><span>{rangeText(m.units, whole)}</span></div>
          ))}
        </details>
      )}
    </div>
  );
};

/** Aussicht auf der Firmenseite; überall sonst steht sie am Rundenknopf. */
export const ForecastCard = ({ forecast }: { forecast: Forecast | null }) => {
  const { t } = useTranslation("reports");
  return forecast && (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <LineChart className="h-4 w-4" />{t("forecast.title", { quarter: formatters.quarter(forecast.quarter, forecast.year) })}
      </h2>
      <ForecastDetails forecast={forecast} wide />
    </Card>
  );
};
