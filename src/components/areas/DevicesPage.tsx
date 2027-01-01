import { useState } from "react";
import { Cpu, Factory, Monitor, Plus, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Row, Section } from "@/components/desk/List";
import { rangeText } from "@/components/ForecastCard";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { formatCurrency, formatPercent, formatSignedPercent } from "@/lib/formatters";
import { nameOf, shows } from "@/lib/game/Desk";
import { familyOf } from "@/lib/game/Family";
import { formatters } from "@/lib/i18n";

const whole = (n: number) => formatters.number(Math.round(n));

export const DevicesPage = () => {
  const { t } = useTranslation(["desk", "ui"]);
  const { game, forecast, open } = useGame();
  const [showOld, setShowOld] = useState(false);
  const current = game.models.filter(m => m.status !== "discontinued").reverse();
  const old = game.models.filter(m => m.status === "discontinued").reverse();
  const families = [...new Set(game.models.map(familyOf))];
  const first = game.models.find(m => m.id === families[0]);

  return (
    <>
      <Section title={t("desk:devices.selling")}>
        {current.length === 0 && (
          old.length > 0 ? <Row icon={Monitor} title={t("desk:devices.noneNow")} />
            : <Row icon={Monitor} title={t("desk:devices.none")} detail={t("desk:devices.noneDetail")} />
        )}
        {current.map(m => {
          const plan = forecast?.models.find(p => p.id === m.id);
          const short = !!plan && plan.produced < plan.wanted;
          return (
            <Row
              key={m.id} icon={Monitor} title={nameOf(m)} onClick={() => open({ kind: "device", id: m.id })} warning={short}
              detail={m.status === "development" ? t("desk:devices.development", { pct: formatPercent(m.developmentProgress ?? 0) })
                : plan && t("desk:devices.expected", { units: rangeText(plan.units, whole) })}
              value={formatCurrency(m.price)} note={plan && t("desk:devices.building", { units: whole(plan.produced) })}
            />
          );
        })}
      </Section>
      <Button className="h-12 md:h-11 w-full text-base md:w-auto" variant={current.length === 0 ? "default" : "outline"} onClick={() => open({ kind: "workshop" })}>
        <Plus className="!size-5" />{t("desk:devices.new")}
      </Button>

      {forecast && game.models.length > 0 && (shows.capacity(game, forecast) || shows.supply(game) || shows.families(game)) && (
        <Section title={t("desk:devices.production")}>
          {shows.capacity(game, forecast) && (
            <Row
              icon={Factory} title={t("ui:capacity.title")} onClick={() => open({ kind: "capacity" })} warning={forecast.capacity.ordered > forecast.capacity.units}
              detail={t("desk:devices.capacityDetail", { used: whole(forecast.capacity.used), units: whole(forecast.capacity.units) })
                + (forecast.capacity.now.lines > 0 ? `, ${t("desk:devices.lines", { count: forecast.capacity.now.lines })}` : "")}
            />
          )}
          {shows.supply(game) && (
            <Row
              icon={Cpu} title={t("ui:supply.title")} onClick={() => open({ kind: "supply" })} warning={forecast.supply.market.warning !== null || forecast.supply.market.share < 1}
              detail={forecast.supply.contract
                ? t("desk:devices.supplyContract", { units: whole(forecast.supply.contract.units) })
                : t("desk:devices.supplyDetail", { value: formatSignedPercent(forecast.supply.market.index - 1) })}
            />
          )}
          {shows.families(game) && (
            <Row
              icon={Users} title={t("ui:family.title")} onClick={() => open({ kind: "families" })}
              detail={t("desk:devices.familiesDetail", { count: families.length, name: first ? nameOf(first) : "" })}
            />
          )}
        </Section>
      )}

      {old.length > 0 && (
        <section>
          <button
            type="button" aria-expanded={showOld} onClick={() => setShowOld(!showOld)}
            className="min-h-[44px] px-1 text-sm text-muted-foreground underline decoration-dotted underline-offset-4"
          >{t("desk:devices.old", { count: old.length })}</button>
          {showOld && (
            <Section>
              {old.map(m => (
                <Row key={m.id} title={nameOf(m)} faded onClick={() => open({ kind: "device", id: m.id })}
                  detail={t("desk:devices.oldDetail", { units: whole(m.unitsSold) })} />
              ))}
            </Section>
          )}
        </section>
      )}
    </>
  );
};
