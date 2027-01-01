import { useRef, useState, type ReactNode, type TouchEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Undo2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Outlook } from "@/components/desk/Outlook";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { SceneContext } from "@/hooks/useScene";

interface Props {
  title: string;
  hint?: ReactNode;
  /** Hier wird entschieden: Unten stehen dann die Wirkung und der Weg zurück. */
  decides?: boolean;
  /** Ein Tipp daneben schließt nicht: Hier ginge Getipptes verloren. */
  keep?: boolean;
  /** Eigene Fußzeile, etwa ein Eingabefeld. */
  footer?: ReactNode;
  /** Oberer Rand im Miami-Stil, etwa ein Porträt. Färbt das ganze Blatt ein. */
  hero?: ReactNode;
  children: ReactNode;
}

/** Unter jedem Blatt, auf dem man etwas entscheidet: was es bewirkt, und der Weg zurück. */
const DecisionFooter = () => {
  const { t } = useTranslation("desk");
  const { forecast, last, undo, close } = useGame();
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1 px-1"><Outlook forecast={forecast} /></div>
      <Button variant="ghost" size="icon" className="h-12 w-12 md:h-11 md:w-11" disabled={!last} onClick={undo} aria-label={t("undo")} title={t("undo")}>
        <Undo2 className="!size-5" />
      </Button>
      <Button className="h-12 md:h-11 px-5 text-base font-semibold" onClick={close}>{t("ready")}</Button>
    </div>
  );
};

/** So weit muss man ein Blatt nach unten ziehen, damit es zugeht (Pixel). */
const PULL_TO_CLOSE = 90;

/** Ein Blatt: am Handy von unten, auf größeren Bildschirmen rechts. Die Seite dahinter bleibt, wie sie ist. */
export const Sheet = ({ title, hint, decides = false, keep = false, footer, hero, children }: Props) => {
  const { t } = useTranslation("common");
  const { close } = useGame();
  const [pull, setPull] = useState(0);
  const from = useRef<number | null>(null);

  const grip = {
    onTouchStart: (e: TouchEvent) => { from.current = e.touches[0].clientY; },
    onTouchMove: (e: TouchEvent) => { if (from.current !== null) setPull(Math.max(0, e.touches[0].clientY - from.current)); },
    onTouchEnd: () => {
      if (pull > PULL_TO_CLOSE) close();
      from.current = null;
      setPull(0);
    },
  };

  return (
    <SceneContext value={hero ? "miami" : ""}>
    <DialogPrimitive.Root open onOpenChange={next => { if (!next) close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 md:bg-black/40" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onInteractOutside={keep ? e => e.preventDefault() : undefined}
          // Den Fokus auf das Blatt selbst, sonst klappt am Handy die Tastatur auf.
          onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          style={pull > 0 ? { transform: `translateY(${pull}px)` } : undefined}
          data-sheet
          className={`${hero ? "miami" : ""} fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-var(--bar-top)-0.5rem)] flex-col rounded-t-2xl border-t bg-card px-1.5 pb-1.5 text-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom md:left-auto md:top-[var(--bar-top)] md:max-h-none md:w-[28rem] md:rounded-none md:border-l md:border-t-0 md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=open]:slide-in-from-right md:pb-5 md:pl-0 md:pr-5 md:pt-4`}
        >
          <div className="shrink-0 touch-none pl-4 pr-1 pt-2 md:touch-auto" {...grip}>
            <div className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/40 md:hidden" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 py-2.5">
                <DialogPrimitive.Title className="break-words text-lg font-semibold leading-snug">{title}</DialogPrimitive.Title>
                {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
              </div>
              <DialogPrimitive.Close className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground" aria-label={t("close")}>
                <X className="h-5 w-5" />
              </DialogPrimitive.Close>
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-5 pt-1 text-sm">{hero}{children}</div>
          {(decides || footer) && <div className="shrink-0 border-t px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2">{footer ?? <DecisionFooter />}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
    </SceneContext>
  );
};
