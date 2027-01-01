import garage from "@/assets/hq-garage.jpg";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { IntroFooter } from "./IntroFooter";
import { UserProfile } from "./UserProfile";
import { User } from "@supabase/supabase-js";
import type { GameState } from "@/lib/game/NewGame";
import { formatters } from "@/lib/i18n";

interface GameIntroProps {
  onComplete: () => void;
  user: User | null;
  /** Die laufende Partie in diesem Browser. */
  localGame: GameState | null;
  onContinueGame?: () => void;
  onOpenLoadManager?: () => void;
}

export const GameIntro = ({ onComplete, user, localGame, onContinueGame, onOpenLoadManager }: GameIntroProps) => {
  const { t } = useTranslation(['game']);

  return (
    // Unten bleibt Platz für die Leiste und den Rand der Röhre, sonst verdecken sie die letzten Zeilen.
    <div className="grid min-h-[calc(100svh-var(--bar-top))] pb-[calc(var(--bar-foot)+1.5rem)] grid-rows-[auto_1fr] lg:grid-cols-[1.15fr_1fr] lg:grid-rows-1">
      <div className="relative h-[40vh] max-h-[26rem] min-h-[13rem] lg:h-auto lg:max-h-none">
        <img src={garage} alt="" width={1024} height={1024} className="absolute inset-0 h-full w-full object-cover object-[60%_28%]" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-transparent from-50% to-background lg:bg-gradient-to-r lg:from-60%" />
      </div>

      <div className="relative -mt-9 flex w-full max-w-lg flex-col gap-4 justify-self-center px-8 pb-7 lg:mt-0 lg:justify-center lg:py-10 lg:pl-4 lg:pr-12">
        <h1 className="glow font-display text-4xl leading-tight text-[hsl(var(--strong))] lg:text-5xl">Computer<br />Tycoon</h1>
        <p className="leading-snug">{t('game:intro.short')}</p>

        <div className="mt-auto grid gap-2.5 lg:mt-4">
          {localGame && (
            <Button onClick={onContinueGame} className="h-auto min-h-[56px] md:h-auto w-full flex-col gap-0 py-2 shadow-[0_0_18px_hsl(33_100%_58%/0.4)]">
              <span className="text-lg">{t('game:intro.continueGame')}</span>
              <span className="max-w-full truncate text-xs">{localGame.company.name}, {formatters.quarter(localGame.quarter, localGame.year)}</span>
            </Button>
          )}
          <Button
            onClick={onComplete} variant={localGame ? "outline" : "default"}
            className={localGame ? "h-12 w-full md:h-12" : "h-14 w-full text-lg shadow-[0_0_18px_hsl(33_100%_58%/0.4)] md:h-14"}
          >
            {t(localGame ? 'game:intro.newGame' : 'game:intro.button')}
          </Button>
          {user && (
            <div className={localGame ? "grid" : "grid grid-cols-2 gap-2.5"}>
              {!localGame && <Button onClick={onContinueGame} variant="outline" className="w-full">{t('game:intro.continueGame')}</Button>}
              <Button onClick={onOpenLoadManager} variant="outline" className="w-full">{t('game:intro.loadGame')}</Button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <UserProfile user={user} />
            <LanguageSwitcher variant="toggle" size="sm" />
          </div>
        </div>
        <IntroFooter />
      </div>
    </div>
  );
};
