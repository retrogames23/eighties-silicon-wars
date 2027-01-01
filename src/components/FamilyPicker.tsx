// Werkbank: Nachfolger einer Produktfamilie oder Neuanfang.

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";
import { adviseFamily, SUCCESSOR_COST, type FamilyOutlook } from "@/lib/game/Family";
import { formatSignedPercent } from "@/lib/formatters";

interface Props {
  families: FamilyOutlook[];
  /** ID der Familie; null = Neuanfang. */
  value: string | null;
  onChange: (family: string | null) => void;
}

export const FamilyPicker = ({ families, value, onChange }: Props) => {
  const { t } = useTranslation("ui");
  const advised = adviseFamily(families);
  const options = [
    ...families.map(f => ({
      id: f.id as string | null, label: t("family.picker.successor", { name: f.name }),
      info: t("family.picker.successorInfo", {
        saving: Math.round((1 - SUCCESSOR_COST) * 100),
        loyalty: formatSignedPercent(f.loyalty), drag: formatSignedPercent(f.drag), total: formatSignedPercent(f.total),
      }),
    })),
    { id: null, label: t("family.picker.fresh"), info: t("family.picker.freshInfo") },
  ];
  return (
    <Card className="retro-border bg-card/20 backdrop-blur-sm p-4 mb-4 text-sm">
      <fieldset className="space-y-2">
        <legend className="font-semibold text-neon-cyan mb-2">{t("family.picker.title")}</legend>
        {options.map(o => (
          <label key={o.id ?? "fresh"} className="flex items-start gap-3 min-h-[44px] cursor-pointer">
            <input type="radio" name="family" className="mt-1" checked={value === o.id} onChange={() => onChange(o.id)} />
            <span>
              <span className="font-medium">{o.label}</span>
              {o.id === advised && <Badge variant="outline" className="ml-2 text-neon-green">{t("family.picker.recommended")}</Badge>}
              <span className="block text-muted-foreground">{o.info}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Card>
  );
};
