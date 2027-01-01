import { useEffect, useMemo, useState } from "react";
import { deskItems, priceGains, type DeskItem, type PriceGains } from "@/lib/game/Desk";
import { forecastQuarter, type Forecast } from "@/lib/game/Forecast";
import type { GameState } from "@/lib/game/NewGame";

/** Prognose fürs laufende Quartal und was daraus zu entscheiden ist; rechnet nach jeder Entscheidung neu. */
export function useForecast(gameState: GameState): { forecast: Forecast | null; items: DeskItem[] } {
  const [result, setResult] = useState<{ forecast: Forecast | null; gains: PriceGains }>({ forecast: null, gains: {} });
  useEffect(() => {
    let current = true;
    const run = async () => {
      const forecast = await forecastQuarter(gameState);
      if (!current) return;
      setResult(r => ({ ...r, forecast }));
      const gains = forecast ? await priceGains(gameState, forecast) : {};
      if (current) setResult({ forecast, gains });
    };
    // Kurz warten, damit schnelles Tippen nicht jedes Mal rechnet.
    const timer = setTimeout(() => void run().catch(e => {
      console.error("[Forecast] failed", e);
      if (current) setResult({ forecast: null, gains: {} });
    }), 250);
    return () => { current = false; clearTimeout(timer); };
  }, [gameState]);

  const { forecast, gains } = result;
  // Die Liste folgt dem Spielstand sofort: Ein angenommener Vorschlag verschwindet, bevor neu gerechnet ist.
  const items = useMemo(() => deskItems(gameState, forecast, gains), [gameState, forecast, gains]);
  return { forecast, items };
}
