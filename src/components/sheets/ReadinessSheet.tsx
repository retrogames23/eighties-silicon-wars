import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Row } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import type { ReadinessIssue } from "@/lib/game/TurnReadiness";

/** Was den Rundenwechsel aufhält, mit dem Weg zur Lösung. */
export const ReadinessSheet = ({ issues, onProceed }: { issues: ReadinessIssue[]; onProceed: () => void }) => {
  const { t } = useTranslation("story");
  const { open, close } = useGame();
  const blocked = issues.some(i => i.severity === "blocker");
  return (
    <Sheet title={t(blocked ? "ready.blocked" : "ready.warning")}>
      <ul className="divide-y overflow-hidden rounded-lg border">
        {issues.map(i => (
          <Row
            key={i.id} icon={AlertTriangle} title={t(`ready.${i.id}.title`)} detail={t(`ready.${i.id}.text`)}
            onClick={() => { close(); open(i.target); }}
          />
        ))}
      </ul>
      {!blocked && <Button variant="outline" className="h-12 w-full md:h-11" onClick={onProceed}>{t("ready.proceed")}</Button>}
    </Sheet>
  );
};
