import { useState } from "react";
import { AlertTriangle, ChevronRight, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ForecastDetails, hasForecastAlert } from "@/components/ForecastCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBackLayer } from "@/hooks/useBackLayer";
import { formatCompactCurrency } from "@/lib/formatters";
import type { Forecast } from "@/lib/game/Forecast";
import { formatters } from "@/lib/i18n";

interface Props {
  forecast: Forecast | null;
  busy: boolean;
  onNextTurn: () => void;
  /** Platz für den Berater, der sich selbst hier einhängt. */
  advisorSlot: (element: HTMLDivElement | null) => void;
}

/** Drei Ziffern genügen: Die Prognose ist eine Spanne, keine Zusage. */
const rough = (amount: number) => {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(amount) || 1)) - 2);
  return Math.round(amount / step) * step;
};

/** Berater, Aussicht und Rundenknopf: was man zum Abschließen einer Runde braucht. */
export const TurnBar = ({ forecast, busy, onNextTurn, advisorSlot }: Props) => {
  const { t } = useTranslation(["ui", "reports"]);
  const [details, setDetails] = useState(false);
  useBackLayer(details, () => setDetails(false));
  const cash = forecast && (forecast.cash.low + forecast.cash.high) / 2;

  return (
    <div className="flex items-center gap-1.5 p-2 md:flex-wrap md:border-t md:p-3">
      <div ref={advisorSlot} className="h-11 w-11 shrink-0" />
      <button
        type="button" onClick={() => setDetails(true)} disabled={!forecast}
        className="min-h-[44px] min-w-0 flex-1 rounded-md px-1 text-left leading-tight hover:bg-muted"
      >
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {forecast && hasForecastAlert(forecast) && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber" aria-label={t("ui:dashboard.forecastAlert")} />}
          <span className="truncate underline decoration-dotted underline-offset-4">{t("ui:dashboard.cashAfter")}</span>
        </span>
        <span className={`block truncate text-sm font-semibold ${forecast && forecast.cash.low < 0 ? "text-destructive" : ""}`}>
          {cash === null ? "…" : `≈ ${formatCompactCurrency(rough(cash))}`}
        </span>
      </button>
      <Button onClick={onNextTurn} disabled={busy} className="h-12 shrink-0 gap-1 px-3 text-base font-semibold md:h-12 md:w-full">
        {busy && <Loader2 className="animate-spin" />}
        {t("ui:dashboard.nextTurn")}
        <ChevronRight className="!size-5 max-[359px]:hidden" />
      </Button>

      <Dialog open={details} onOpenChange={setDetails}>
        {forecast && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("reports:forecast.title", { quarter: formatters.quarter(forecast.quarter, forecast.year) })}</DialogTitle>
              <DialogDescription className="text-left">{t("reports:forecast.hint")}</DialogDescription>
            </DialogHeader>
            <ForecastDetails forecast={forecast} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};
