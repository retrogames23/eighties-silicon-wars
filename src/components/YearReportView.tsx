// Ein Geschäftsjahr: Zahlen, Jahresziel, Gründe und Entscheidungen. Für Hauptversammlung und Archiv.

import { useTranslation } from "react-i18next";
import { RIVALS } from "@/lib/game/CompetitorAI";
import type { YearEvent, YearGoal, YearReport } from "@/lib/game/Chronicle";
import type { SalesChange } from "@/lib/game/SalesAnalysis";
import { vcById } from "@/lib/vcCharacters";
import type { InvestorId } from "@/lib/game/Investors";

export const firmName = (id: string) => RIVALS.find(r => r.id === id)?.name ?? id;

/** Gemeinsame Schreibweisen für Jahresbericht und Rückblick. */
export function useReportText() {
  const { t, i18n } = useTranslation(["reports", "ui", "lategame"]);
  const money = (n: number) => new Intl.NumberFormat(i18n.language, {
    style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
  }).format(n);
  const count = (n: number) => Math.round(n).toLocaleString(i18n.language);
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${count(Math.abs(n))}`;
  /** Über ein Jahr zählt die Richtung: „Ausverkaufte Geräte +500“ hieße sonst das Gegenteil. */
  const cause = (c: SalesChange) => c.cause === "soldOut" || c.cause === "rivalsSoldOut"
    ? t(`reports:year.${c.cause}.${c.units > 0 ? "up" : "down"}`)
    : t(`reports:analysis.causes.${c.cause}`, { firm: c.rival && firmName(c.rival) });
  const goal = (g: YearGoal) => t(g.defend ? "reports:year.goalDefend" : "reports:year.goalOvertake", { firm: firmName(g.rival) });
  const event = (e: YearEvent): string => {
    switch (e.kind) {
      case "device": return t("reports:year.events.device", { name: e.name });
      case "project":
      case "projectDone": return t(`reports:year.events.${e.kind}`, { name: t(`lategame:projects.${e.project}.name`), level: e.level });
      case "investor": return t("reports:year.events.investor", { name: vcById(e.investor as InvestorId).name, amount: money(e.amount) });
      case "loan": return t("reports:year.events.loan", { amount: money(e.amount) });
      case "line": return t("reports:year.events.line");
      case "rivalGone": return t("reports:year.events.rivalGone", { firm: firmName(e.rival) });
    }
  };
  return { t, i18n, money, count, signed, cause, goal, event };
}

const tone = (n: number) => n > 0 ? "text-green-400" : n < 0 ? "text-red-400" : "";
/** So viele Gründe einzeln, der Rest zusammengefasst — die Summe geht immer auf. */
const TOP_CAUSES = 5;

export const YearReportView = ({ report: r, previous }: { report: YearReport; previous?: YearReport }) => {
  const { t, i18n, money, count, signed, cause, goal, event } = useReportText();
  const percent = `${r.share.toLocaleString(i18n.language, { maximumFractionDigits: 1 })} %`;
  const top = r.changes.slice(0, TOP_CAUSES);
  const rest = r.changes.slice(TOP_CAUSES).reduce((s, c) => s + c.units, 0);
  const rows: [string, string][] = [
    [t("ui:meeting.revenue"), money(r.revenue)],
    [t("ui:meeting.profit"), money(r.profit)],
    [t("ui:meeting.share"), percent],
    [t("ui:meeting.cash"), money(r.cash)],
    [t("ui:value.title"), t("ui:value.withRank", { value: money(r.value), rank: r.rank })],
    ...(previous ? [[t("year.rankBefore"), String(previous.rank)] as [string, string]] : []),
    ...(r.topRival ? [[t("ui:meeting.rival", { name: firmName(r.topRival.id) }), money(r.topRival.value)] as [string, string]] : []),
    ...(r.bestDevice ? [[t("year.bestDevice"), t("year.bestDeviceUnits", { name: r.bestDevice.name, units: count(r.bestDevice.units) })] as [string, string]] : []),
  ];
  return (
    <div className="space-y-4 text-sm">
      {r.goal && (
        <p className={`rounded-md border p-3 font-semibold ${r.goal.met ? "text-neon-green" : "text-yellow-300"}`}>
          {t(r.goal.met ? "year.goalMet" : "year.goalMissed", { goal: goal(r.goal) })}
        </p>
      )}
      <div className="space-y-1">
        {rows.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <span className="text-muted-foreground">{label}</span><span className="font-mono text-right">{amount}</span>
          </div>
        ))}
      </div>
      {r.quarters < 4 && <p className="text-xs text-muted-foreground">{t("year.partial", { quarters: r.quarters })}</p>}

      <div className="space-y-1">
        <div className="font-semibold">{t("year.whyTitle")}</div>
        <p className="text-muted-foreground">{t(r.quarters === 4 ? "year.why" : "year.whyPartial", { before: count(r.unitsBefore), after: count(r.unitsAfter) })}</p>
        {[...top.map(c => [cause(c), c.units] as const), ...(rest !== 0 ? [[t("year.otherCauses"), rest] as const] : [])].map(([label, units]) => (
          <div key={label} className="flex justify-between gap-3">
            <span>{label}</span><span className={`font-mono ${tone(units)}`}>{signed(units)}</span>
          </div>
        ))}
        {r.missed > 0 && <p className="text-yellow-300">{t("year.missed", { units: count(r.missed) })}</p>}
      </div>

      {r.events.length > 0 && (
        <div>
          <div className="font-semibold">{t("year.eventsTitle")}</div>
          <ul className="list-disc list-inside">
            {r.events.map((e, i) => <li key={i}><span className="font-mono text-muted-foreground">Q{e.quarter}</span> {event(e)}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
};
