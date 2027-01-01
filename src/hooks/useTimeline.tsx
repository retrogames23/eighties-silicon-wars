import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import { amend, begin, commit, decide, undo, type DecisionLabel } from "@/lib/game/Decisions";
import type { GameState } from "@/lib/game/NewGame";

export type Change = (g: GameState) => GameState;

/** Der Spielstand mit allem, was sich in diesem Quartal noch zurücknehmen lässt. */
export function useTimeline(start: () => GameState) {
  const { t } = useTranslation("desk");
  const [timeline, setTimeline] = useState(() => begin(start()));
  const notice = useRef<{ dismiss: () => void } | null>(null);

  const dismiss = () => { notice.current?.dismiss(); notice.current = null; };

  return {
    gameState: timeline.state,
    last: timeline.past.at(-1) ?? null,

    /** Eine Entscheidung. Mit `notice` meldet sie sich und lässt sich gleich dort zurücknehmen. */
    decide: (label: DecisionLabel, change: Change, text?: string | true) => {
      // Der Knopf der vorigen Meldung nähme sonst diese Entscheidung zurück.
      dismiss();
      setTimeline(s => decide(s, label, change));
      if (!text) return;
      const back = () => setTimeline(undo);
      notice.current = toast({
        title: t(`done.${label.text}`, label.params ?? {}),
        description: text === true ? undefined : text,
        action: <ToastAction altText={t("undo")} onClick={back}>{t("undo")}</ToastAction>,
      });
    },
    undo: () => { dismiss(); setTimeline(undo); },
    commit: useCallback((change: Change) => setTimeline(s => commit(s, change)), []),
    amend: useCallback((change: Change) => setTimeline(s => amend(s, change)), []),
    open: (state: GameState) => { dismiss(); setTimeline(begin(state)); },
  };
}
