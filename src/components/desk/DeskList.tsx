// Der Schreibtisch: was ansteht. Ein Tipp auf den Knopf nimmt den Vorschlag an, einer auf die Zeile zeigt die Einzelheiten.

import { useState } from "react";
import { Check, ChevronRight, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import advisorImg from "@/assets/advisor-dilbert.webp";
import { Row } from "@/components/desk/List";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency } from "@/lib/formatters";
import { characterOf } from "@/lib/game/CompetitorAI";
import { openDecisions, type DeskItem } from "@/lib/game/Desk";
import { formatters } from "@/lib/i18n";
import { sfx } from "@/lib/sfx";

/** Mehr passt am Handy nicht auf einen Bildschirm. */
const SHOWN = 6;
/** Nach einem Tipp rückt die Liste auf. Ein zweiter, zu schneller Tipp träfe sonst den nächsten Vorschlag. */
const PAUSE = 450;

const MONEY = ["salary", "limit", "payment", "price", "advised", "spent"];
const ROUNDED = ["gain", "cost", "amount"];

/** Zahlen und Kennungen eines Vorschlags in der Sprache des Spielers. */
const useItemText = () => {
  const { t } = useTranslation(["desk", "ui", "economy", "lategame"]);
  return (item: DeskItem) => {
    const p: Record<string, string | number> = { ...item.params };
    for (const k of MONEY) if (typeof p[k] === "number") p[k] = formatCurrency(p[k]);
    for (const k of ROUNDED) if (typeof p[k] === "number") p[k] = formatCompactCurrency(Number(p[k].toPrecision(2)));
    for (const k of ["units", "stock", "sold", "produced", "wanted"]) if (typeof p[k] === "number") p[k] = formatters.number(p[k]);
    if (p.client) p.client = t(`desk:order.clients.${p.client}.name`);
    if (p.maker) p.maker = t(`desk:pact.makers.${p.maker}.name`);
    if (p.chip) p.chip = t(`desk:pact.type.${p.chip}`);
    if (p.role) p.role = t(`desk:roles.${p.role}`);
    if (p.area) p.area = t(`economy:budget.${p.area}`);
    if (p.project) p.project = t(`lategame:projects.${p.project}.name`);
    if (p.segment) p.segment = t(`desk:segments.${p.segment}`);
    if (p.firm) p.firm = characterOf(String(p.firm))?.name ?? p.firm;
    const text = (part: string) => t(`desk:items.${item.text}.${part}`, p);
    return { title: text("title"), detail: text("detail"), button: item.accept || item.target.kind === "workshop" ? text("button") : null };
  };
};

export const DeskList = ({ heading = "h2" }: { heading?: "h2" | "h3" }) => {
  const { t } = useTranslation("desk");
  const { items, last, decide, undo, open, forecast } = useGame();
  const textOf = useItemText();
  const [all, setAll] = useState(false);
  const [paused, setPaused] = useState(false);
  const Heading = heading;
  const count = openDecisions(items);
  const shown = all ? items : items.slice(0, SHOWN);

  const accept = (item: DeskItem) => {
    if (paused) return;
    if (!item.accept) { open(item.target); return; }
    setPaused(true);
    setTimeout(() => setPaused(false), PAUSE);
    decide(item.accept.label, item.accept.change);
    sfx.click();
  };

  return (
    <section>
      <div className="mb-2 flex min-h-[44px] items-center justify-between gap-3 pl-1">
        <div className="min-w-0" aria-live="polite">
          <Heading className="text-lg font-semibold leading-tight">{t("title")}</Heading>
          <p className="truncate text-xs text-muted-foreground">
            {last ? t("last", { what: t(`done.${last.text}`, last.params ?? {}) }) : t("open", { count })}
          </p>
        </div>
        {last && <Button variant="outline" className="shrink-0 px-3 md:h-11" onClick={undo}><Undo2 />{t("undo")}</Button>}
      </div>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {shown.map(item => {
          const { title, detail, button } = textOf(item);
          return (
            <Row
              key={item.id} title={title} detail={detail} warning={item.tone === "urgent"} onClick={() => open(item.target)}
              action={button && (
                <Button
                  variant={item.tone === "urgent" ? "default" : "secondary"} className="h-11 max-w-[8.5rem] whitespace-normal px-3 leading-tight md:h-11"
                  aria-disabled={paused} aria-label={`${title}: ${button}`} onClick={() => accept(item)}
                >{button}</Button>
              )}
            />
          );
        })}
        {items.length === 0 && (
          <li className="flex min-h-[56px] items-center gap-3 px-3 py-3 text-sm">
            <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden />{t(forecast ? "nothing" : "thinking")}
          </li>
        )}
        {items.length > SHOWN && !all && (
          <li><button type="button" className="min-h-[44px] w-full text-sm text-muted-foreground hover:bg-muted/50" onClick={() => setAll(true)}>{t("showMore", { count: items.length - SHOWN })}</button></li>
        )}
        <li>
          <button type="button" className="flex min-h-[52px] w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" onClick={() => open({ kind: "advisor" })}>
            <img src={advisorImg} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full bg-muted object-cover object-top" />
            <span className="min-w-0 flex-1 text-sm">{t("askAdvisor")}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      </ul>
    </section>
  );
};
