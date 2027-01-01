import { Building2, Cpu, Monitor, Zap, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatCompactCurrency } from "@/lib/formatters";
import type { GameState } from "@/lib/game/NewGame";
import { formatters } from "@/lib/i18n";

const COMPANY_ICONS: Record<string, LucideIcon> = { building: Building2, cpu: Cpu, monitor: Monitor, zap: Zap };

/** Firma, Quartal und Kasse: während der Partie auf jeder Seite zu sehen. */
export const CompanyStatus = ({ gameState: { company, quarter, year } }: { gameState: GameState }) => {
  const { t } = useTranslation("ui");
  const Icon = COMPANY_ICONS[company.logo] ?? Building2;
  return (
    <div className="tube display flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2.5">
      <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1 leading-tight">
        <h1 className="truncate font-display text-sm text-[hsl(var(--strong))]">{company.name}</h1>
        <p className="text-xs text-muted-foreground">{formatters.quarter(quarter, year)}</p>
      </div>
      <div className="shrink-0 text-right leading-tight">
        <div className={`text-lg font-semibold leading-tight ${company.cash < 0 ? "text-destructive" : ""}`}>{formatCompactCurrency(company.cash)}</div>
        <div className="text-xs text-muted-foreground">{t("value.cash")}</div>
      </div>
    </div>
  );
};
