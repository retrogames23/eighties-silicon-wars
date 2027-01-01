import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { hasForecastAlert } from "@/components/ForecastCard";
import { formatCompactCurrency } from "@/lib/formatters";
import type { Forecast } from "@/lib/game/Forecast";

/** Drei Ziffern genügen: Die Prognose ist eine Spanne, keine Zusage. */
const rough = (amount: number) => {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(amount) || 1)) - 2);
  return Math.round(amount / step) * step;
};

/** Womit am Quartalsende zu rechnen ist. Ändert sich mit jeder Entscheidung. */
export const Outlook = ({ forecast, link = false }: { forecast: Forecast | null; link?: boolean }) => {
  const { t } = useTranslation("ui");
  const cash = forecast && (forecast.cash.low + forecast.cash.high) / 2;
  return (
    <span className="block leading-tight">
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {forecast && hasForecastAlert(forecast) && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber" aria-label={t("dashboard.forecastAlert")} />}
        <span className={`truncate ${link ? "underline decoration-dotted underline-offset-4" : ""}`}>{t("dashboard.cashAfter")}</span>
      </span>
      <span className={`block truncate text-sm font-semibold ${forecast && forecast.cash.low < 0 ? "text-destructive" : ""}`}>
        {cash === null ? "…" : `≈ ${formatCompactCurrency(rough(cash))}`}
      </span>
    </span>
  );
};
