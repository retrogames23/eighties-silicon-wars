// Der Bericht nach jeder Runde: was herauskam, warum, und was am Markt geschah.
// Nach dem vierten Quartal folgt die Hauptversammlung.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AnnualMeeting } from "@/components/report/AnnualMeeting";
import { MarketStep } from "@/components/report/MarketStep";
import { ReasonStep } from "@/components/report/ReasonStep";
import { ResultStep } from "@/components/report/ResultStep";
import { Button } from "@/components/ui/button";
import { useBackLayer } from "@/hooks/useBackLayer";
import { SceneContext } from "@/hooks/useScene";
import type { PlayedQuarter } from "@/hooks/useQuarterTurn";
import type { GameState } from "@/lib/game/NewGame";
import { formatters } from "@/lib/i18n";

type Step = "result" | "reason" | "market" | "meeting";

interface Props {
  played: PlayedQuarter;
  /** Der Stand nach der Runde. */
  gameState: GameState;
  /** Die Redaktion schreibt noch. */
  writing: boolean;
  /** Letztes Quartal der Partie: Weiter geht es zur Schlusswertung. */
  isFinal: boolean;
  onDone: () => void;
}

export const QuarterReport = ({ played, gameState, writing, isFinal, onDone }: Props) => {
  const { t } = useTranslation("story");
  const { year, quarter } = played;
  const analysis = played.results.salesAnalysis;
  const steps: Step[] = [
    "result",
    // Ohne Gerät im Handel gibt es nichts zu erklären.
    ...(analysis.before + analysis.after > 0 ? ["reason" as const] : []),
    "market",
    ...(quarter === 4 && !isFinal ? ["meeting" as const] : []),
  ];
  const [at, setAt] = useState(0);
  const step = steps[at], last = at === steps.length - 1;
  const top = useRef<HTMLDivElement>(null);

  // „Zurück“ blättert im Bericht. Vom ersten Schritt führt es an den Schreibtisch (Index.tsx).
  useBackLayer(at >= 1, () => setAt(0));
  useBackLayer(at >= 2, () => setAt(1));
  useBackLayer(at >= 3, () => setAt(2));

  useEffect(() => {
    top.current?.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [at]);

  const forward = () => last ? onDone() : setAt(at + 1);
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight" && !last) forward();
    else if (e.key === "ArrowLeft" && at > 0) setAt(at - 1);
    else if (e.key === "Enter" && e.target === top.current) forward();
  };

  const title = formatters.quarter(quarter, year);
  return (
    <SceneContext value={step === "meeting" ? "miami" : ""}>
    <div onKeyDown={keys} className={`${step === "meeting" ? "miami" : ""} fixed inset-x-0 bottom-0 top-[var(--bar-top)] z-50 flex flex-col bg-background text-foreground`}>
      <div ref={top} tabIndex={-1} role="region" aria-label={t(`steps.${step}`, { year })} className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">
        <div key={step} className="mx-auto w-full max-w-2xl space-y-5 p-4 animate-in fade-in slide-in-from-right-4 md:p-8">
          <p className="text-sm text-muted-foreground">{title} · {t("progress", { at: at + 1, of: steps.length })}</p>
          {step === "result" && <ResultStep played={played} />}
          {step === "reason" && <ReasonStep played={played} />}
          {step === "market" && <MarketStep played={played} gameState={gameState} writing={writing} />}
          {step === "meeting" && <AnnualMeeting year={year} results={played.results.investorGoals ?? []} gameState={gameState} />}
        </div>
      </div>
      <div className="shrink-0 border-t bg-card px-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:pb-5">
        <div className="mx-auto flex max-w-2xl items-center gap-2 p-3 md:px-8">
          {at > 0
            ? <Button variant="outline" size="icon" className="h-12 w-12 shrink-0 md:h-12 md:w-12" onClick={() => setAt(at - 1)} aria-label={t("back")}><ChevronLeft className="!size-5" /></Button>
            : <Button variant="ghost" className="h-12 shrink-0 px-2 text-muted-foreground md:h-12" onClick={onDone}>{t(isFinal ? "toEnd" : "skip")}</Button>}
          <Button className="h-12 min-w-0 flex-1 gap-1 whitespace-normal px-3 text-base font-semibold leading-tight md:h-12" onClick={forward}>
            {last ? isFinal ? t("toEnd") : t("continue", { quarter: formatters.quarter(quarter === 4 ? 1 : quarter + 1, quarter === 4 ? year + 1 : year) }) : t(`next.${steps[at + 1]}`)}
            <ChevronRight className="!size-5" />
          </Button>
        </div>
      </div>
    </div>
    </SceneContext>
  );
};
