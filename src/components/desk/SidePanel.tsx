import { useTranslation } from "react-i18next";
import { DeskList } from "@/components/desk/DeskList";
import { Ranking } from "@/components/desk/Ranking";
import { ForecastDetails } from "@/components/ForecastCard";
import { useGame } from "@/hooks/useGame";
import { formatters } from "@/lib/i18n";

/** Rechte Spalte auf großen Bildschirmen: Was ansteht, was herauskommt und wo man steht. */
export const SidePanel = ({ withDesk }: { withDesk: boolean }) => {
  const { t } = useTranslation(["desk", "reports", "ui"]);
  const { forecast } = useGame();
  return (
    <div className="space-y-6">
      {withDesk && <DeskList heading="h3" />}
      {forecast && (
        <section className="space-y-3">
          <h3 className="font-semibold">{t("reports:forecast.title", { quarter: formatters.quarter(forecast.quarter, forecast.year) })}</h3>
          <ForecastDetails forecast={forecast} />
        </section>
      )}
      <section className="space-y-2">
        <h3 className="font-semibold">{t("ui:value.title")}</h3>
        <Ranking />
      </section>
    </div>
  );
};
