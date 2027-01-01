import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Facts, Row, Section, Why } from "@/components/desk/List";
import { useReportText } from "@/components/YearReportView";
import type { PlayedQuarter } from "@/hooks/useQuarterTurn";
import { formatCompactCurrency, formatCurrency } from "@/lib/formatters";
import type { TurnNote } from "@/lib/game/ReportStory";
import { formatters } from "@/lib/i18n";
import { chipText } from "@/utils/chipText";

const ICONS = { good: CheckCircle2, bad: AlertTriangle, info: Info };
const COLORS = { good: "text-primary", bad: "text-amber", info: "text-muted-foreground" };

const Note = ({ note }: { note: TurnNote }) => {
  const { t } = useTranslation(["story", "hardware", "desk"]);
  const { event } = useReportText();
  const Icon = ICONS[note.tone];
  const text = note.kind === "event" ? event(note.event)
    : note.kind === "chip" ? t("story:notes.chip", { name: note.chip.name, text: chipText(t, { ...note.chip, year: note.chip.developedYear, quarter: note.chip.developedQuarter, launchCost: note.chip.cost }) })
    : note.kind === "order" ? t(`story:notes.order.${note.text}`, { client: t(`desk:order.clients.${note.client}.name`), name: note.rival, units: formatters.number(note.units), amount: formatCompactCurrency(Math.abs(note.amount)) })
    : note.kind === "pact" ? t(`story:notes.pact.${note.text}`, { name: note.firm, maker: note.maker && t(`desk:pact.makers.${note.maker}.name`), chip: note.chip, amount: formatCompactCurrency(note.amount ?? 0) })
    : t(`story:notes.${note.kind}`, { ...note });
  return <li className="flex gap-2.5"><Icon className={`mt-0.5 h-5 w-5 shrink-0 ${COLORS[note.tone]}`} aria-hidden />{text}</li>;
};

/** Erst das Ergebnis, groß. Alle Posten stehen in der Rechnung darunter. */
export const ResultStep = ({ played: { results, notes } }: { played: PlayedQuarter }) => {
  const { t } = useTranslation(["story", "reports", "desk"]);
  const models = (results.modelSales ?? results.modelResults ?? []) as
    { modelName: string; unitsSold: number; revenue: number; price: number; stock?: number; missed?: number }[];
  const total: number = results.netCashFlow ?? results.netProfit, before = results.previous;
  const expenses = Object.entries(results.expenses as Record<string, number>).filter(([, n]) => n > 0);
  const spent = expenses.reduce((s, [, n]) => s + n, 0);
  const number = (n: number) => formatters.number(n);
  const change = before ? Math.round(total - before.netCashFlow) : 0;

  return (
    <>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{t(total < 0 ? "story:result.loss" : "story:result.profit")}</h2>
        <p data-result className={`font-display text-4xl font-semibold leading-tight md:text-5xl ${total < 0 ? "text-destructive" : "text-primary"}`}>
          {total > 0 ? "+" : ""}{formatCompactCurrency(total)}
        </p>
        <p className="text-muted-foreground">
          {change !== 0 && `${t(change > 0 ? "story:result.better" : "story:result.worse", { amount: formatCompactCurrency(Math.abs(change)) })} `}
          {results.cashBefore !== undefined && t("story:result.cash", { amount: formatCompactCurrency(results.cashBefore + total) })}
        </p>
      </div>

      {notes.length > 0 && <ul className="space-y-2.5">{notes.map((n, i) => <Note key={i} note={n} />)}</ul>}

      {models.length > 0 ? (
        <Section title={t("story:result.sold")}>
          {models.map(m => (
            <Row
              key={m.modelName} title={m.modelName} warning={(m.missed ?? 0) > 0}
              detail={(m.missed ?? 0) > 0 ? t("story:result.missed", { units: number(m.missed!) }) : (m.stock ?? 0) > 0 ? t("story:result.stock", { units: number(m.stock!) }) : t("story:result.price", { price: formatCurrency(m.price || 0) })}
              value={t("story:result.units", { units: number(m.unitsSold) })} note={formatCompactCurrency(m.revenue)}
            />
          ))}
          {results.bigOrder?.delivered > 0 && (
            <Row
              title={t("story:result.order", { client: t(`desk:order.clients.${results.bigOrder.client}.name`) })} detail={results.bigOrder.device}
              value={t("story:result.units", { units: number(results.bigOrder.delivered) })} note={formatCompactCurrency(results.bigOrder.revenue)}
            />
          )}
        </Section>
      ) : <p>{t("story:result.nothing")}</p>}

      <Why title={t("story:result.bill")}>
        <div className="space-y-4 text-foreground">
          <Facts
            rows={[[t("reports:financial.revenue.total"), formatCurrency(results.totalRevenue)], (results.licenseIncome ?? 0) > 0 && [t("reports:financial.revenue.licenses"), formatCurrency(results.licenseIncome)], (results.chipFee ?? 0) > 0 && [t("reports:financial.revenue.chipFee"), formatCurrency(results.chipFee)]]}
            total={[t("reports:financial.revenue.title"), formatCurrency(results.totalRevenue + (results.licenseIncome ?? 0) + (results.chipFee ?? 0))]}
          />
          <Facts rows={expenses.map(([key, n]) => [t(`reports:financial.expenses.${key}`), formatCurrency(-n)])} total={[t("reports:financial.expenses.title"), formatCurrency(-spent)]} />
          {results.cashBefore !== undefined && <Facts rows={[[t("story:result.cashBefore"), formatCurrency(results.cashBefore)]]} total={[t("story:result.cashAfter"), formatCurrency(results.cashBefore + total)]} />}
          <div className="space-y-2 text-muted-foreground">
            {(results.developmentSpent ?? 0) > 0 && <p>{t("reports:analysis.developmentPaid", { amount: formatCurrency(results.developmentSpent) })}</p>}
            {results.stock && Math.round(results.stock.change) !== 0 && (
              <p>{t(results.stock.change > 0 ? "reports:analysis.stockUp" : "reports:analysis.stockDown", { amount: formatCurrency(Math.abs(results.stock.change)), value: formatCurrency(results.stock.value) })}</p>
            )}
            {(results.clearanceIncome ?? 0) > 0 && <p>{t("reports:analysis.clearance", { amount: formatCurrency(results.clearanceIncome) })}</p>}
          </div>
        </div>
      </Why>
    </>
  );
};
