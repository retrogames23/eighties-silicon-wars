import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Glass } from "@/components/frame/Glass";
import { MusicButton } from "@/components/frame/MusicControls";
import { ScanlineButton } from "@/components/frame/ScanlineButton";

/**
 * Leiste des Gehäuses auf jeder Seite, dazu die Bildröhre. Ihre Höhe steht als --bar-top in index.css; Fenster beginnen darunter.
 * `foot`: auf der Startseite unten, mit beschrifteten Knöpfen wie an einem Monitor.
 */
export const TopBar = ({ children, foot = false, desk = false }: { children?: ReactNode; foot?: boolean; desk?: boolean }) => {
  const { t } = useTranslation("ui");
  if (foot) return (
    <>
      <div className="case sticky top-0 z-[104] h-[var(--bar-top)]" aria-hidden />
      <header data-foot className="case fixed inset-x-0 bottom-0 z-[110] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-[5.25rem] max-w-6xl items-center justify-between gap-3 px-6">
          <span className="font-display text-sm" aria-hidden>Color Monitor</span>
          <div className="flex gap-3">
            <MusicButton label={t("screen.sound")} />
            <ScanlineButton label={t("screen.lines")} />
          </div>
          <Led />
        </div>
      </header>
      <Glass />
    </>
  );
  return (
    <>
      <header className="case sticky top-0 z-[110] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]">
        <div className="flex h-[3.25rem] items-center gap-1 pl-2 pr-1 md:pl-3">
          <div className="flex h-full min-w-0 flex-1 items-center">{children}</div>
          <MusicButton />
        </div>
      </header>
      <Glass desk={desk} />
    </>
  );
};

const Led = () => <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#ff3a20] shadow-[0_0_9px_#ff4a30]" />;
