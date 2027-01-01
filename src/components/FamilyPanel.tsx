// Übersicht der eigenen Produktfamilien: Stammkunden, Altlasten und Rat.

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { familyOutlook, type Owners } from "@/lib/game/Family";
import { usualBuyers } from "@/lib/game/Market";
import type { ComputerModel } from "@/types/ComputerModel";
import { formatSignedPercent } from "@/lib/formatters";

interface Props {
  models: ComputerModel[];
  owners?: Owners;
  year: number;
  quarter: number;
  onDevelop: (family: string) => void;
}

export const FamilyPanel = ({ models, owners, year, quarter, onDevelop }: Props) => {
  const { t, i18n } = useTranslation("ui");
  if (models.length === 0) return null;
  const families = familyOutlook(models, owners, usualBuyers(year, quarter), year, quarter);
  const share = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  return (
    <Card className="retro-border bg-card/50 backdrop-blur-sm p-6 text-sm space-y-4">
      <div>
        <h3 className="text-lg font-bold text-primary neon-text flex items-center gap-2"><Users className="w-5 h-5" />{t("family.title")}</h3>
        <p className="text-muted-foreground">{t("family.intro")}</p>
      </div>
      {families.length === 0 && <p className="text-muted-foreground">{t("family.empty")}</p>}
      {families.map(f => (
        <div key={f.id} className="border-t border-border pt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="font-semibold">{f.name} <span className="text-muted-foreground font-normal">· {t("family.generation", { number: f.generation })}</span></div>
            {f.generation > 1 && <p className="text-muted-foreground">{t("family.latest", { name: f.latest })}</p>}
            <p>{t("family.owners", { units: f.owners.toLocaleString(i18n.language), share: share.format(f.share * 100) })}</p>
            <p className="text-muted-foreground">{t("family.effect", { loyalty: formatSignedPercent(f.loyalty), drag: formatSignedPercent(f.drag), total: formatSignedPercent(f.total) })}</p>
            <p className={f.total >= 0 ? "text-neon-green" : "text-yellow-300"}>{t(f.total >= 0 ? "family.advice.continue" : "family.advice.stop")}</p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0 min-h-[44px]" onClick={() => onDevelop(f.id)}>{t("family.develop")}</Button>
        </div>
      ))}
    </Card>
  );
};
