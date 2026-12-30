// Alle abgeschlossenen Geschäftsjahre, das neueste zuerst.

import { BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useReportText, YearReportView } from "@/components/YearReportView";
import type { Chronicle } from "@/lib/game/Chronicle";
import { vcById } from "@/lib/vcCharacters";

export const YearArchiveCard = ({ chronicle }: { chronicle?: Chronicle }) => {
  const { t, money } = useReportText();
  const reports = chronicle?.reports ?? [];
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><BookOpen className="w-4 h-4" />{t("year.archive")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {reports.length === 0 && <p className="text-sm text-muted-foreground">{t("year.archiveEmpty")}</p>}
        {reports.map((r, i) => (
          <details key={r.year} className="rounded-md border p-3">
            <summary className="cursor-pointer text-sm">
              <span className="font-semibold">{r.year}</span>{" "}
              <span className="text-muted-foreground">{t("year.summary", { rank: r.rank, value: money(r.value), profit: money(r.profit) })}</span>
            </summary>
            <div className="pt-3 space-y-3">
              <YearReportView report={r} previous={reports[i - 1]} />
              {r.investors.map(g => (
                <p key={g.investor} className={`text-sm ${g.met ? "text-neon-green" : "text-red-400"}`}>
                  {t(g.met ? "ui:meeting.met" : "ui:meeting.missed", { name: vcById(g.investor).name })}
                </p>
              ))}
            </div>
          </details>
        )).reverse()}
      </CardContent>
    </Card>
  );
};
