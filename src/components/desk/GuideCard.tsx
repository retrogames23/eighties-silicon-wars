import { ChevronRight, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useGame } from "@/hooks/useGame";

/** Das geführte erste Jahr: immer nur der nächste Schritt, und warum. */
export const GuideCard = () => {
  const { t } = useTranslation("story");
  const { guide, hideGuide, open } = useGame();
  if (!guide) return null;
  const { id, quarter, target, done, total } = guide;
  const key = id === "finish" ? `finish.q${quarter}` : id;
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {t("guide.label", { quarter })}
          <span className="flex gap-1" role="img" aria-label={t("guide.progress", { done, total })}>
            {Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 w-4 rounded-full ${i < done ? "bg-primary" : i === done ? "bg-foreground" : "bg-muted-foreground/40"}`} />)}
          </span>
        </span>
        <span className="mt-1 block font-semibold leading-snug">{t(`guide.${key}.title`)}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{t(`guide.${key}.text`)}</span>
      </span>
      {target && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  );
  return (
    <section data-guide={id} className="flex items-start rounded-lg border border-primary/40 bg-primary/10" aria-live="polite">
      {target
        ? <button type="button" className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-3 pr-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" onClick={() => open(target)}>{body}</button>
        : <div className="flex min-w-0 flex-1 items-center p-3 pr-0">{body}</div>}
      <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground" onClick={hideGuide} aria-label={t("guide.hide")} title={t("guide.hide")}>
        <X className="h-4 w-4" />
      </button>
    </section>
  );
};
