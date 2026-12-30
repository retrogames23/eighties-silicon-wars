// Prognose fürs laufende Quartal, rechnet bei jeder Entscheidung neu.

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { AlertTriangle, LineChart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatters } from "@/lib/i18n";
import { forecastQuarter, type Forecast, type Range } from "@/lib/game/Forecast";

const compactMoney = (language: string) => {
  const format = new Intl.NumberFormat(language, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
  return (n: number) => format.format(n);
};

export const rangeText = ({ low, high }: Range, format: (n: number) => string): string =>
  format(low) === format(high) ? format(low) : `${format(low)} – ${format(high)}`;

const percent = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(Math.round(n * 100))} %`;

/** Namen der laufenden Krisen mit ihrer Wirkung. */
const crisisText = (f: Forecast, t: (key: string, options?: Record<string, unknown>) => string): string => {
  const effects = [
    Math.round(f.crisisEffect.demand * 100) !== 0 && t("forecast.demand", { value: percent(f.crisisEffect.demand) }),
    Math.round(f.crisisEffect.parts * 100) !== 0 && t("forecast.parts", { value: percent(f.crisisEffect.parts) }),
  ].filter(Boolean).join(", ");
  return t("forecast.crisis", { names: `${f.crises.map(c => t(`crises.${c}`)).join(", ")} (${effects})` });
};

export const ForecastCard = ({ gameState }: { gameState: unknown }) => {
  const { t, i18n } = useTranslation("reports");
  const [forecast, setForecast] = useState<Forecast | null>(null);

  useEffect(() => {
    let current = true;
    // Kurz warten, damit Schieberegler nicht bei jedem Pixel rechnen.
    const timer = setTimeout(() => {
      forecastQuarter(gameState)
        .then(f => { if (current) setForecast(f); })
        .catch(e => { console.error("[Forecast] failed", e); if (current) setForecast(null); });
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [gameState]);

  if (!forecast) return null;
  const money = compactMoney(i18n.language);
  const whole = (n: number) => formatters.number(Math.round(n));
  const fields: [string, Range, (n: number) => string][] = [
    ["units", forecast.units, whole], ["revenue", forecast.revenue, money],
    ["cashFlow", forecast.cashFlow, money], ["cash", forecast.cash, money],
  ];

  return (
    <Card className="retro-border bg-card/50 backdrop-blur-sm p-4 mb-6 text-sm">
      <h3 className="font-bold text-neon-cyan flex items-center gap-2">
        <LineChart className="w-4 h-4" />{t("forecast.title", { quarter: formatters.quarter(forecast.quarter, forecast.year) })}
      </h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-2">
        {fields.map(([key, range, format]) => (
          <div key={key}>
            <div className="text-muted-foreground text-xs">{t(`forecast.${key}`)}</div>
            <div className={`font-mono ${range.low < 0 ? "text-red-400" : "text-neon-green"}`}>{rangeText(range, format)}</div>
          </div>
        ))}
      </div>
      {forecast.failure !== "none" && (
        <p className="text-red-400 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{t(`forecast.${forecast.failure}`)}</p>
      )}
      {forecast.crises.length > 0 && <p className="text-yellow-300">{crisisText(forecast, t)}</p>}
      {forecast.models.length === 0 ? <p className="text-muted-foreground">{t("forecast.noDevice")}</p> : (
        <details>
          <summary className="cursor-pointer text-muted-foreground">{t("forecast.models")}</summary>
          {forecast.models.map(m => (
            <div key={m.id} className="flex justify-between gap-3"><span>{m.name}</span><span className="font-mono">{rangeText(m.units, whole)}</span></div>
          ))}
        </details>
      )}
      <p className="text-xs text-muted-foreground mt-1">{t("forecast.hint")}</p>
    </Card>
  );
};
