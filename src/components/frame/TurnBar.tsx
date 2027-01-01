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
  /** Platz für den Berater, der sich selbst hier einhängt. */
  advisorSlot: (element: HTMLDivElement | null) => void;
}

/** Berater, Aussicht und Rundenknopf: was man zum Abschließen einer Runde braucht. */
export const TurnBar = ({ forecast, busy, onNextTurn, onDetails, advisorSlot }: Props) => {
  const { t } = useTranslation("ui");

  return (
    <div className="flex items-center gap-1.5 p-2 md:flex-wrap md:border-t md:p-3">
      <div ref={advisorSlot} className="h-11 w-11 shrink-0" />
      <button
        type="button" onClick={onDetails} disabled={!forecast}
        className="min-h-[44px] min-w-0 flex-1 rounded-md px-1 text-left hover:bg-muted"
      >
        <Outlook forecast={forecast} link />
      </button>
      <Button onClick={onNextTurn} disabled={busy} className="h-12 shrink-0 gap-1 px-3 text-base font-semibold md:h-12 md:w-full">
        {busy && <Loader2 className="animate-spin" />}
        {t("dashboard.nextTurn")}
        <ChevronRight className="!size-5 max-[359px]:hidden" />
      </Button>
    </div>
  );
};
