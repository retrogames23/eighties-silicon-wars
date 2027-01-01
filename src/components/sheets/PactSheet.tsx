import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Facts, Part, Why } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency } from "@/lib/formatters";
import { characterOf } from "@/lib/game/CompetitorAI";
import { bestMarketHardware } from "@/lib/game/CustomChips";
import { nextQuarter } from "@/lib/game/Difficulty";
import { answerPact, MAKERS, MORE, PACT_ANSWERS, pactOutlook, raisedFee, takerOf, TERM, type PactAnswer, type Pacts } from "@/lib/game/Pacts";
import { formatters } from "@/lib/i18n";

/** Auf zwei Stellen genau: Mehr weiß niemand vorher. */
const rough = (n: number) => formatCompactCurrency(Number(Math.abs(n).toPrecision(2)));
const firm = (id: string) => characterOf(id)?.name ?? id;
const percent = (share: number) => formatters.number(Math.round(share * 100));

/** Was schon vereinbart ist. */
const Running = ({ pacts }: { pacts: Pacts }) => {
  const { t } = useTranslation(["desk", "hardware"]);
  const { supplier, chips = [] } = pacts;
  return (
    <>
      {supplier && <p>{t("desk:pact.running", { maker: t(`desk:pact.makers.${supplier.maker}.name`), percent: percent(supplier.discount), count: supplier.left, cpu: MAKERS[supplier.maker].cpus.at(-1) })}</p>}
      {chips.map(c => (
        <p key={c.id}>{t(c.royalty ? "desk:pact.chipRoyalty" : "desk:pact.chipPaid", { name: c.name, rival: firm(c.from), type: t(`desk:pact.type.${c.type}`), amount: formatCurrency(c.royalty ?? 0) })}</p>
      ))}
    </>
  );
};

/** Angebot eines Chipherstellers oder Rivalen mit zwei oder drei Antworten, sonst die laufenden Abkommen. */
export const PactSheet = () => {
  const { t } = useTranslation("desk");
  const { game, decide } = useGame();
  const { offer, ...pacts } = game.pacts ?? {};
  // Was geantwortet wurde, ändert die Schätzung nicht.
  const o = useMemo(() => offer ? pactOutlook(game, offer) : null, [game, offer]);
  const running = pacts.supplier || (pacts.chips?.length ?? 0) > 0;
  if (!offer || !o) {
    return running ? <Sheet title={t("pact.title")}><Running pacts={pacts} /></Sheet> : null;
  }

  const name = offer.kind === "supplier" ? t(`pact.makers.${offer.maker}.name`) : firm(offer.rival);
  const next = nextQuarter(game.year, game.quarter), start = formatters.quarter(next.quarter, next.year);
  const taker = offer.kind === "chip" ? takerOf(game, offer.rival) : null;
  const facts: [string, string][] = offer.kind === "supplier" ? [
    [t("pact.discount"), t("pact.percent", { value: percent(offer.discount) })],
    [t("pact.onlyCpu"), MAKERS[offer.maker].cpus.at(-1)!],
    [t("pact.term"), t("pact.termValue", { count: TERM, start })],
  ] : offer.kind === "licence" ? [
    [t("pact.yourChip"), offer.chip.name],
    [t("pact.fee"), formatCurrency(offer.fee)],
  ] : [
    [t(`pact.type.${offer.chip.type}`), offer.chip.name],
    [t("pact.performance"), t("pact.performanceValue", { points: offer.chip.performance, market: bestMarketHardware(offer.chip.type, game.year, game.quarter).performance })],
    [t("pact.partPrice"), formatCurrency(offer.chip.cost)],
  ];
  const text: Record<PactAnswer, string> = offer.kind === "supplier" ? {
    accept: t("pact.supplier.accept", { saving: rough(o.saving), lag: rough(o.lag), context: o.lag > 0 ? undefined : "free" }), decline: t("pact.supplier.decline"), more: "", buy: "",
  } : offer.kind === "licence" ? {
    accept: t("pact.licence.accept", { fee: formatCurrency(offer.fee), harm: rough(o.harm), context: o.harm > 0 ? undefined : "free" }),
    more: t("pact.licence.more", { fee: formatCurrency(raisedFee(offer)), percent: percent(MORE), chance: percent(o.chance) }), decline: t("pact.licence.decline", { rival: name }), buy: "",
  } : {
    accept: t("pact.chip.accept", { amount: formatCurrency(offer.chip.royalty ?? 0) }), buy: t("pact.chip.buy", { price: formatCurrency(offer.price) }),
    decline: taker ? t("pact.chip.decline", { rival: taker.name }) : t("pact.chip.declineAlone"), more: "",
  };
  const answer = (a: PactAnswer) => decide({ key: "pact", text: `pact.${a}`, params: { name } }, g => answerPact(g, a));

  return (
    <Sheet title={t(`pact.${offer.kind}.title`, { name })} hint={offer.kind === "supplier" ? t(`pact.makers.${offer.maker}.text`) : t(`pact.${offer.kind}.text`, { name })} decides>
      <Facts rows={facts} />

      <fieldset>
        <legend className="mb-1 font-medium">{t("order.answer")}</legend>
        <div className="divide-y overflow-hidden rounded-lg border">
          {PACT_ANSWERS[offer.kind].map(a => (
            <button
              key={a} type="button" aria-pressed={offer.answer === a} onClick={() => answer(a)}
              className={`flex min-h-[64px] w-full items-center gap-3 border-l-4 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${offer.answer === a ? "border-l-primary bg-primary/15" : "border-l-transparent hover:bg-muted/50"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(`pact.answers.${offer.kind}.${a}`)}</span>
                <span className="block text-xs text-muted-foreground">{text[a]}</span>
              </span>
              {Math.round(o[a]) !== 0 && (
                <span className={`max-w-[7.5rem] shrink-0 text-right text-sm font-semibold ${o[a] < 0 ? "text-destructive" : "text-primary"}`}>{t(o[a] < 0 ? "pact.worse" : "pact.better", { amount: rough(o[a]) })}</span>
              )}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{t("pact.estimate", { count: TERM })}</p>
      </fieldset>

      {offer.kind === "supplier" && <p className="text-amber">{t("pact.supplier.bound")}</p>}
      {offer.kind === "chip" && offer.price > game.company.cash && <p className="text-amber">{t("pact.chip.cash")}</p>}
      {running && <Part title={t("pact.title")}><Running pacts={pacts} /></Part>}

      <Why>
        <p>{t("pact.why.start", { start })}</p>
        <p>{t(`pact.why.${offer.kind}`)}</p>
        {offer.kind === "licence" && <p>{t("pact.why.chance")}</p>}
      </Why>
    </Sheet>
  );
};
