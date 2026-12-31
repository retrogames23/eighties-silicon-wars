import { useEffect, useSyncExternalStore } from 'react';
import { Volume2, VolumeX, SkipBack, SkipForward, Music2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { PLAYLIST, getMusicState, initMusic, skipTrack, subscribeMusic, toggleMusic } from '@/lib/musicPlayer';

/**
 * Schmale Leiste ganz oben, einmal in App.tsx. Sie hat ihren eigenen Platz und verdeckt so nichts;
 * Fenster und Dialoge beginnen darunter (Höhe 2.5rem, auch in tailwind.config und den ui-Bausteinen).
 */
export const MusicToggle = () => {
  const { t } = useTranslation('ui');
  const { playing, trackIndex } = useSyncExternalStore(subscribeMusic, getMusicState);
  useEffect(initMusic, []);

  const { title } = PLAYLIST[trackIndex];
  const label = playing ? t('music.off') : t('music.on');
  const skip = (step: number, name: string, Icon: typeof SkipBack) => (
    <Button variant="ghost" size="icon" onClick={() => skipTrack(step)} title={name} aria-label={name}
      className="h-10 w-10 rounded-none">
      <Icon className="h-4 w-4" />
    </Button>
  );

  return (
    <div
      data-music-toggle
      className="pointer-events-auto sticky top-0 z-[110] flex h-10 w-full items-center gap-1 border-b bg-card px-2"
      // Ein offener Dialog soll sich durch den Musikknopf nicht schließen.
      onPointerDown={e => e.stopPropagation()}
      onMouseDown={e => e.preventDefault()}
    >
      {/* Zuerst der Schalter: Er bleibt so beim Ein- und Ausschalten an derselben Stelle. */}
      <Button variant="ghost" size="icon" onClick={toggleMusic} title={label} aria-label={label} aria-pressed={playing}
        className="h-10 w-10 rounded-none">
        {playing ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </Button>
      {playing && skip(-1, t('music.previous'), SkipBack)}
      {playing && skip(1, t('music.next'), SkipForward)}
      {playing && (
        <div className="flex min-w-0 items-center gap-1.5 px-2">
          <Music2 className="h-3.5 w-3.5 shrink-0 animate-pulse text-primary" />
          <span className="truncate text-xs font-medium text-foreground" title={title}>{title}</span>
          <span className="shrink-0 text-[10px] text-muted-foreground">{trackIndex + 1}/{PLAYLIST.length}</span>
        </div>
      )}
    </div>
  );
};
