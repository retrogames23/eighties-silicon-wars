// Betriebskredit: Rahmen, Zins und ob er in diesem Quartal gebraucht wird.

import { formatCurrency } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import type { Forecast } from "@/lib/game/Forecast";

interface Props {
  credit: Forecast["production"]["credit"];
  active: boolean;
  onToggle: (active: boolean) => void;
}

export const OperatingCreditCard = ({ credit, active, onToggle }: Props) => {
  const { t, i18n } = useTranslation("financing");
  const money = formatCurrency;
  return (
    <Card className="retro-border">
      <CardHeader><CardTitle>{t("operating.title")}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">{t("operating.intro")}</p>
        <div className="grid grid-cols-2 gap-3">
          <div>{t("operating.limit")}</div><div className="font-semibold">{money(credit.limit)}</div>
          <div>{t("operating.rate")}</div>
          <div className="font-semibold">{t("loan.ratePa", { rate: (credit.rate * 100).toLocaleString(i18n.language, { maximumFractionDigits: 1 }) })}</div>
          <div>{t("operating.drawn")}</div>
          <div className="font-semibold">{t("operating.drawnValue", { amount: money(credit.drawn), interest: money(credit.interest) })}</div>
        </div>
        <Button className="w-full" variant={active ? "outline" : "default"} onClick={() => onToggle(!active)}>
          {t(active ? "operating.stop" : "operating.start")}
        </Button>
      </CardContent>
    </Card>
  );
};
