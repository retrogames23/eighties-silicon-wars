import { useTranslation } from "react-i18next";
import { Figures, Row, Section, Why } from "@/components/desk/List";
import { GameReview } from "@/components/GameReview";
import { Sunset } from "@/components/scene/Sunset";
import { Button } from "@/components/ui/button";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/formatters";
import { valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID } from "@/lib/game/Market";
import type { GameState } from "@/lib/game/NewGame";
import type { Competitor, GameEndCondition } from "@/lib/game/types";
import { chipText } from "@/utils/chipText";

interface GameEndProps {
  gameEndCondition: GameEndCondition;
  gameState: GameState;
  competitors: Competitor[];
  onRestart: () => void;
}

/** Schlusswertung: erst das Ergebnis, dann was es ausgemacht hat, dann die Rangliste. */
export const GameEnd = ({ gameEndCondition: { outcome, bankruptcy, finalResults }, gameState, competitors, onRestart }: GameEndProps) => {
  const { t } = useTranslation(["story", "game", "ui", "hardware"]);
  const rank = finalResults?.playerRank ?? 0, value = finalResults?.companyValue ?? 0;
  // Nach einer Pleite gibt es keine Wertung; die Liste zeigt dann den letzten Stand.
  const ranking = finalResults?.ranking.length ? finalResults.ranking : valueRanking(gameState, competitors);
  const revenue = finalResults?.totalRevenue || gameState.totalRevenue || 0;
  const figures: [string, string][] = [
    ...(bankruptcy ? [] : [[t("story:market.rank"), t("story:market.rankOf", { rank, of: ranking.length })], [t("ui:value.title"), formatCompactCurrency(value)]] as [string, string][]),
    [t("story:market.share"), formatPercent(finalResults?.finalMarketShare ?? 0)],
    [t("story:end.revenue"), formatCompactCurrency(revenue)],
    [t("story:end.devices"), String(gameState.models.length)],
  ];

  const triumph = !bankruptcy && rank > 0 && rank <= 3;

  return (
    <div className={triumph ? "miami min-h-screen bg-background" : ""}>
    <div className="mx-auto max-w-2xl space-y-6 p-4 pb-8 md:p-8">
      {triumph && <Sunset top><p className="text-5xl font-extrabold italic leading-none md:text-6xl">{t("story:end.place", { rank })}</p></Sunset>}
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{t("story:end.label")}</p>
        <h1 className={`text-2xl font-semibold leading-snug md:text-3xl ${bankruptcy ? "text-destructive" : rank <= 3 ? "text-primary" : ""}`}>
          {outcome && t(`game:end.result.${outcome}`, {
            rank, value: formatCurrency(value), quarter: bankruptcy?.quarter, year: bankruptcy?.year, limit: formatCurrency(bankruptcy?.limit ?? 0),
          })}
        </h1>
      </div>
      <Figures items={figures} />

      <GameReview gameState={gameState} won={rank === 1} />

      <Section title={t("story:end.ranking")}>
        {ranking.map((c, i) => (
          <Row
            key={c.id} faded={c.bankrupt} title={<span className={c.id === PLAYER_ID ? "text-primary" : ""}>{i + 1}. {c.name}</span>}
            value={c.bankrupt ? t("ui:value.bankrupt") : formatCompactCurrency(c.value)} note={t("story:end.share", { value: formatPercent(c.marketShare) })}
          />
        ))}
      </Section>

      <div className="text-sm">
        {gameState.customChips.length > 0 && (
          <Why title={t("story:end.chips", { count: gameState.customChips.length })}>
            {gameState.customChips.map(c => <p key={c.id}><span className="font-semibold text-foreground">{c.name}:</span> {chipText(t, { ...c, year: c.developedYear, quarter: c.developedQuarter, launchCost: c.cost })}</p>)}
          </Why>
        )}
        <Why title={t("story:end.history")}><p>{t("story:end.historyText")}</p></Why>
      </div>

      <Button className="h-12 w-full text-base font-semibold md:h-12" onClick={onRestart}>{t("story:end.again")}</Button>
    </div>
    </div>
  );
};
