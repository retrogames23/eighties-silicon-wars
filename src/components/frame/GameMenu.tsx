import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { HelpCircle, Home, Menu, Save, Tv } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GameHelp } from "@/components/GameHelp";
import { TrackPicker } from "@/components/frame/MusicControls";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserProfile } from "@/components/UserProfile";
import { useBackLayer } from "@/hooks/useBackLayer";
import { hasScanlines, toggleScanlines } from "@/lib/screen";
import type { DifficultyId } from "@/lib/game/Difficulty";

interface Props {
  user: User | null;
  difficulty?: DifficultyId;
  /** Siehe GameHelp. */
  onShowGuide?: () => void;
  onOpenSaves: () => void;
  onLeave: () => void;
}

/** Alles, was man nicht in jeder Runde braucht. */
export const GameMenu = ({ user, difficulty, onShowGuide, onOpenSaves, onLeave }: Props) => {
  const { t } = useTranslation(["ui", "common", "company"]);
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  useBackLayer(open, () => setOpen(false));
  useBackLayer(help, () => setHelp(false));

  const item = (Icon: typeof Home, label: string, action: () => void) => (
    <Button variant="ghost" className="w-full justify-start px-3 md:h-11" onClick={() => { setOpen(false); action(); }}>
      <Icon />{label}
    </Button>
  );

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="ml-0.5 md:h-11 md:w-11" aria-label={t("ui:dashboard.menu")}>
            <Menu className="!size-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-1 p-2">
          {item(HelpCircle, t("common:help"), () => setHelp(true))}
          {item(Save, t("ui:dashboard.saveGame"), onOpenSaves)}
          {item(Home, t("ui:dashboard.leave"), onLeave)}
          {item(Tv, t(hasScanlines() ? "ui:screen.linesOff" : "ui:screen.linesOn"), toggleScanlines)}
          <TrackPicker />
          <div className="flex items-center justify-between gap-2 border-t pt-2">
            <UserProfile user={user} />
            <LanguageSwitcher variant="toggle" size="sm" />
          </div>
          {difficulty && (
            <p className="px-3 py-1 text-xs text-muted-foreground">
              {t("ui:dashboard.difficulty")}: {t(`company:difficulty.${difficulty}.label`)}
            </p>
          )}
        </PopoverContent>
      </Popover>
      <GameHelp open={help} onClose={() => setHelp(false)} onShowGuide={onShowGuide && (() => { setHelp(false); onShowGuide(); })} />
    </>
  );
};
