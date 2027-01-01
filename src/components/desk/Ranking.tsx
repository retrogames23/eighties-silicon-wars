import { useTranslation } from "react-i18next";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency } from "@/lib/formatters";
import { valueRanking } from "@/lib/game/CompanyValue";
import { PLAYER_ID } from "@/lib/game/Market";

/** Alle Firmen nach Wert. */
export const Ranking = () => {
  const { t } = useTranslation("ui");
  const { game } = useGame();
  return (
    <ol className="space-y-1.5 text-sm">
      {valueRanking(game, game.competitors).map((c, i) => (
        <li key={c.id} className={`flex justify-between gap-2 ${c.id === PLAYER_ID ? "font-semibold text-[hsl(var(--strong))]" : c.bankrupt ? "text-muted-foreground line-through" : ""}`}>
          <span className="truncate">{i + 1}. {c.name}</span>
          <span className="whitespace-nowrap">{c.bankrupt ? t("value.bankrupt") : formatCompactCurrency(c.value)}</span>
        </li>
      ))}
    </ol>
  );
};
