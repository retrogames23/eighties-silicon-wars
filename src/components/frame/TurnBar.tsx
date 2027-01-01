import { ChevronRight, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Outlook } from "@/components/desk/Outlook";
import { Button } from "@/components/ui/button";
import type { Forecast } from "@/lib/game/Forecast";

interface Props {
  forecast: Forecast | null;
  busy: boolean;
  onNextTurn: () => void;
  onDetails: () => void;
}

/** Aussicht und Rundenknopf: was man zum Abschließen einer Runde braucht. */
export const TurnBar = ({ forecast, busy, onNextTurn, onDetails }: Props) => {
  const { t } = useTranslation("ui");

  return (
    <div className="flex h-[4.25rem] items-center gap-1.5 px-2 pb-1 md:h-auto md:flex-col md:items-stretch md:gap-3 md:p-3 md:pb-5">
      <button
        type="button" onClick={onDetails} disabled={!forecast}
        className="min-h-[44px] min-w-0 flex-1 rounded-md px-2 text-left hover:bg-muted"
      >
        <Outlook forecast={forecast} link />
      </button>
      <Button onClick={onNextTurn} disabled={busy} className="h-12 shrink-0 gap-1 px-3 text-base font-semibold md:h-12">
        {busy && <Loader2 className="animate-spin" />}
        {t("dashboard.nextTurn")}
        <ChevronRight className="!size-5 max-[359px]:hidden" />
      </Button>
    </div>
  );
};
