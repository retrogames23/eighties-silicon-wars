import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Facts, Part, Why } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency } from "@/lib/formatters";
import { answerOrder, MORE, nextQuarterOf, orderOutlook, PENALTY, REPUTATION, type OrderAnswer, type OrderTerms } from "@/lib/game/BigOrders";
import { formatters } from "@/lib/i18n";

const whole = (n: number) => formatters.number(Math.round(n));
/** Auf zwei Stellen genau: Mehr weiß niemand vorher. */
const rough = (n: number) => formatCompactCurrency(Number(Math.abs(n).toPrecision(2)));

const Terms = ({ order }: { order: OrderTerms }) => {
  const { t } = useTranslation("desk");
  const needs = [t("order.needs.appeal", { points: order.appeal, segment: t(`segments.${order.segment}`) }), order.display && t("order.needs.display"), order.sturdy && t("order.needs.sturdy", { quality: order.sturdy })].filter(Boolean);
  return (
    <>
      <Facts
        rows={[
          [t("order.units"), t("order.pieces", { units: whole(order.units) })],
          [t("order.price"), formatCurrency(order.price)],
          [t("order.delivery"), formatters.quarter(order.quarter, order.year)],
        ]}
        total={[t("order.value"), formatCurrency(order.units * order.price)]}
      />
      <div>
        <p className="font-medium">{t("order.needs.title")}</p>
        <ul className="list-disc pl-5">{needs.map(n => <li key={String(n)}>{n}</li>)}</ul>
      </div>
    </>
  );
};

/** Anfrage eines Großkunden mit drei Antworten, oder der Auftrag, der gerade geliefert wird. */
export const OrderSheet = () => {
  const { t } = useTranslation(["desk", "story"]);
  const { game, forecast, decide, open } = useGame();
  const { offer, due } = game.bigOrders ?? {};
  if (!forecast) return null;

  if (!offer) {
    if (!due) return null;
    const r = forecast.bigOrder;
    return (
      <Sheet title={t(`desk:order.clients.${due.client}.name`)} hint={t("desk:order.dueHint")}>
        <Terms order={due} />
        {r && (
          <p className={r.delivered < r.units ? "text-destructive" : "text-primary"}>
            {r.device === null ? t("desk:order.dueNone", { penalty: formatCurrency(r.penalty) })
              : r.delivered < r.units ? t("desk:order.dueShort", { name: r.device, delivered: whole(r.delivered), units: whole(r.units), penalty: formatCurrency(r.penalty) })
              : t("desk:order.dueFull", { name: r.device, profit: rough(r.profit), context: r.profit < 0 ? "loss" : undefined })}
          </p>
        )}
      </Sheet>
    );
  }

  const scarce = forecast.production.limitedBy === "parts";
  const o = orderOutlook(game, offer, nextQuarterOf(forecast));
  const answer = (a: OrderAnswer) => decide({ key: "order", text: `order.${a}`, params: { client: t(`desk:order.clients.${offer.client}.name`) } }, g => answerOrder(g, a));
  const gain = (n: number | null) => n === null
    ? <span className="text-destructive">{t("desk:order.penaltyOnly", { amount: rough(o.penalty) })}</span>
    : <span className={n < 0 ? "text-destructive" : "text-primary"}>{t(n < 0 ? "desk:order.loss" : "desk:order.gain", { amount: rough(n) })}</span>;
  const taker = o.rival && { name: o.rival.name, amount: rough(o.rivalGain) };
  const choices: [OrderAnswer, string, React.ReactNode][] = [
    ["accept", t("desk:order.acceptText", { price: formatCurrency(offer.price) }), gain(o.gain)],
    ["more", t(taker ? "desk:order.moreText" : "desk:order.moreTextAlone", { percent: Math.round(MORE * 100), chance: Math.round(o.chance * 100), ...taker }), gain(o.gainMore)],
    ["decline", taker ? t("desk:order.declineText", taker) : t("desk:order.declineTextAlone"), null],
  ];

  return (
    <Sheet title={t(`desk:order.clients.${offer.client}.title`)} hint={t(`desk:order.clients.${offer.client}.text`)} decides>
      <Terms order={offer} />

      <fieldset>
        <legend className="mb-1 font-medium">{t("desk:order.answer")}</legend>
        <div className="divide-y overflow-hidden rounded-lg border">
          {choices.map(([a, text, result]) => (
            <button
              key={a} type="button" aria-pressed={offer.answer === a} onClick={() => answer(a)}
              className={`flex min-h-[64px] w-full items-center gap-3 border-l-4 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${offer.answer === a ? "border-l-primary bg-primary/15" : "border-l-transparent hover:bg-muted/50"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(`desk:order.${a}`)}</span>
                <span className="block text-xs text-muted-foreground">{text}</span>
              </span>
              {result && <span className="max-w-[7.5rem] shrink-0 text-right text-sm font-semibold">{result}</span>}
            </button>
          ))}
        </div>
      </fieldset>

      {(o.short > 0 || o.crowded > 0 || scarce || forecast.supply.market.warning !== null) && (
        <div className="space-y-1.5">
          {o.short > 0 && <p className="text-destructive">{t(o.scarce ? "desk:order.shortParts" : "desk:order.short", { units: whole(o.short), penalty: rough(o.short * offer.price * PENALTY) })}</p>}
          {o.short === 0 && o.crowded > 0 && <p className="text-amber">{t("desk:order.crowded", { units: whole(o.crowded) })}</p>}
          {o.scarce && forecast.supply.canSign && forecast.supply.signed === null && forecast.supply.market.warning === null && <p className="text-amber">{t("desk:order.contract")}</p>}
          {scarce && !o.scarce && <p className="text-amber">{t("desk:order.partsNow")}</p>}
          {!scarce && forecast.supply.market.warning !== null && <p className="text-amber">{t("desk:order.parts")}</p>}
        </div>
      )}

      <Part title={t("desk:order.devices")}>
        {o.supplier ? <p>{t("desk:order.supplier", { name: o.supplier.name })}</p> : <p className="text-destructive">{t("desk:order.noSupplier")}</p>}
        <ul className="space-y-1.5">
          {o.devices.map(d => {
            const lacks = [...d.gaps.map(g => t(`desk:order.gaps.${g}`, { points: d.appeal })), ...(d.late ? [t("desk:order.gaps.late")] : [])];
            const Icon = lacks.length > 0 ? X : Check;
            return (
              <li key={d.id} className="flex gap-2">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${lacks.length > 0 ? "text-muted-foreground" : "text-primary"}`} aria-hidden />
                <span><b>{d.name}</b>: {lacks.length > 0 ? lacks.join(", ") : t("desk:order.fits", { points: d.appeal })}</span>
              </li>
            );
          })}
        </ul>
        {o.gainSpecial !== null && o.gainSpecial > Math.max(0, o.gain ?? 0) && <p>{t("desk:order.special", { amount: rough(o.gainSpecial) })}</p>}
        <Button variant="outline" className="h-12 w-full md:h-11" onClick={() => open({ kind: "workshop" })}>{t("desk:order.build")}</Button>
      </Part>

      <Why>
        <p>{t("desk:order.why.first")}</p>
        <p>{t("desk:order.why.penalty", { percent: Math.round(PENALTY * 100), kept: REPUTATION.kept, broken: -REPUTATION.broken })}</p>
        <p>{t("desk:order.why.chance")}</p>
      </Why>
    </Sheet>
  );
};
