import { useEffect, useState } from "react";
import { forecastQuarter, type Forecast } from "@/lib/game/Forecast";

/** Prognose fürs laufende Quartal; rechnet nach jeder Entscheidung neu. */
export function useForecast(gameState: unknown): Forecast | null {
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
  return forecast;
}
