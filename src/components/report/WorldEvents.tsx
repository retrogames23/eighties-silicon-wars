import { useTranslation } from "react-i18next";
import { Row, Section } from "@/components/desk/List";
import { formatSignedPercent } from "@/lib/formatters";
import type { AiWorldEvent } from "@/services/LivingWorldService";

/** Ereignisse der Welt und was sie an Teilepreisen und Nachfrage ändern. */
export const WorldEvents = ({ title, events }: { title: string; events: AiWorldEvent[] }) => {
  const { t } = useTranslation(["story", "reports"]);
  return (
    <Section title={title}>
      {events.map(e => {
        const price = (e.applied_effects?.price_multiplier ?? 1) - 1, demand = e.applied_effects?.demand_delta ?? 0;
        const effects = [
          Math.round(demand * 100) !== 0 && t("reports:whyPanel.demand", { value: formatSignedPercent(demand) }),
          Math.round(price * 100) !== 0 && t("reports:whyPanel.price", { value: formatSignedPercent(price) }),
        ].filter(Boolean);
        return <Row key={e.id} title={e.headline} detail={[effects.join(", ") || t("story:events.none"), effects.length > 0 && t("story:events.lasts", { count: Math.max(1, e.remaining_quarters) })].filter(Boolean).join(" · ")} />;
      })}
    </Section>
  );
};
