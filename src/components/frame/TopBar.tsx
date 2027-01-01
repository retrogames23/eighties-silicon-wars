import type { ReactNode } from "react";
import { MusicButton } from "@/components/frame/MusicControls";

/** Kopfzeile jeder Seite. Ihre Höhe steht als --bar-top in index.css; Fenster beginnen darunter. */
export const TopBar = ({ children }: { children?: ReactNode }) => (
  <header className="sticky top-0 z-[110] border-b bg-card pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]">
    <div className="flex h-12 items-center gap-1 pl-3 pr-1 md:pl-4">
      <div className="flex h-full min-w-0 flex-1 items-center">{children}</div>
      <MusicButton />
    </div>
  </header>
);
