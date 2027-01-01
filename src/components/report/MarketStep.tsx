import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Figures } from "@/components/desk/List";
import { WorldEvents } from "@/components/report/WorldEvents";
import type { NewsEvent } from "@/data/NewsEvents";
import type { PlayedQuarter } from "@/hooks/useQuarterTurn";
import { formatCompactCurrency, formatPercent } from "@/lib/formatters";
import { valueRanking } from "@/lib/game/CompanyValue";
import { imageLevel, PLAYER_ID } from "@/lib/game/Market";
import type { GameState } from "@/lib/game/NewGame";
import { formatters } from "@/lib/i18n";

/** Erster Monat des Quartals. */
const MONTHS = ["january", "april", "july", "october"];

/** Wo die Firma steht, und die Zeitung dazu. */
export const MarketStep = ({ played, gameState, writing }: { played: PlayedQuarter; gameState: GameState; writing: boolean }) => {
  const { t } = useTranslation(["story", "news", "ui"]);
  const { results, marketData: market, newsEvents, year, quarter } = played;
  const ranking = valueRanking(gameState, gameState.competitors);
  const rank = ranking.findIndex(r => r.id === PLAYER_ID);
  const points = Math.round(results.reputationChange ?? 0);
  const text = (s: string) => s.startsWith("news:") ? t(s) : s;
  const [lead, ...others]: NewsEvent[] = newsEvents;

  return (
    <>
      <h2 className="text-lg font-semibold">{t("story:market.title")}</h2>
      <Figures items={[
        [t("story:market.rank"), t("story:market.rankOf", { rank: rank + 1, of: ranking.length })],
        [t("story:market.share"), formatPercent(results.marketShare)],
        ...(imageLevel(gameState.company.brandImage) !== "ordinary" ? [[t("story:market.image"), t(`ui:price.goals.level.${imageLevel(gameState.company.brandImage)}`)] as [string, string]] : []),
        [t("story:market.reputation"), `${Math.round(results.reputation)}${points !== 0 ? ` (${points > 0 ? "+" : "−"}${Math.abs(points)})` : ""}`],
      ]} />

      <article className="paper rounded-sm bg-[#f3eee0] p-4 text-[#1c1a17] shadow-lg md:p-6" aria-label={t("news:title")}>
        <header className="border-b-4 border-double border-[#1c1a17] pb-2 text-center">
          <p className="font-serif text-2xl font-bold leading-tight md:text-4xl">{t("news:title")}</p>
          <p className="flex justify-between text-xs"><span>{t("news:issue")} {(year - 1983) * 4 + quarter}</span><span>{t(`news:months.${MONTHS[quarter - 1]}`)} {year}</span></p>
        </header>
        {lead && (
          <div className="py-3">
            <h3 className="break-words font-serif text-xl font-bold leading-snug [hyphens:auto] md:text-2xl">{text(lead.headline)}</h3>
            <p className="mt-1.5 text-sm leading-relaxed">{text(lead.content)}</p>
          </div>
        )}
        {others.length > 0 && (
          <div className="divide-y divide-[#1c1a17]/25 border-t border-[#1c1a17]">
            {others.map(n => (
              <details key={n.id} className="group">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center py-2 font-serif text-base font-semibold leading-snug [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 break-words">{text(n.headline)}</span><span className="pl-2 text-lg group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="pb-3 text-sm leading-relaxed">{text(n.content)}</p>
              </details>
            ))}
          </div>
        )}
        {writing && <p role="status" className="flex items-center gap-2 border-t border-[#1c1a17] pt-3 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("story:market.writing")}</p>}
        {market && market.top.length > 0 && (
          <footer className="mt-1 border-t-2 border-[#1c1a17] pt-2 text-sm">
            <p className="font-semibold">{t("story:market.top")}</p>
            <ol>
              {market.top.slice(0, 3).map((d, i) => (
                <li key={`${d.firmId}:${d.name}`} className={`flex justify-between gap-3 ${d.firmId === PLAYER_ID ? "font-bold" : ""}`}>
                  <span>{i + 1}. {d.name} ({d.firm})</span><span>{formatters.number(d.units)}</span>
                </li>
              ))}
            </ol>
            <p className="pt-1">{t("story:market.total", { value: formatCompactCurrency(market.value) })}{market.growth !== null && ` ${t("story:market.growth", { value: `${market.growth > 0 ? "+" : ""}${formatPercent(market.growth * 100)}` })}`}</p>
          </footer>
        )}
      </article>

      {played.upcomingEvents.length > 0 && <WorldEvents title={t("story:events.upcoming")} events={played.upcomingEvents} />}
    </>
  );
};
