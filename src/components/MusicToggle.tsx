import { useEffect, useSyncExternalStore } from 'react';
import { Volume2, VolumeX, SkipBack, SkipForward, Music2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { PLAYLIST, getMusicState, initMusic, skipTrack, subscribeMusic, toggleMusic } from '@/lib/musicPlayer';

/** Steht einmal in App.tsx und liegt über Fenstern und Dialogen, damit er immer erreichbar ist. */
export const MusicToggle = () => {
  const { t } = useTranslation('ui');
  const { playing, trackIndex } = useSyncExternalStore(subscribeMusic, getMusicState);
  useEffect(initMusic, []);

  const { title } = PLAYLIST[trackIndex];
  const label = playing ? t('music.off') : t('music.on');
  const skip = (step: number, name: string, Icon: typeof SkipBack) => (
    <Button variant="ghost" size="icon" onClick={() => skipTrack(step)} title={name} aria-label={name}
      className="h-8 w-8 rounded-full">
      <Icon className="h-4 w-4" />
    </Button>
  );

  return (
    <div
      data-music-toggle
      className="pointer-events-auto fixed bottom-24 left-4 z-[70] flex items-center gap-1 rounded-full border bg-card/90 p-1 shadow-md backdrop-blur-sm md:bottom-4"
      // Ein offener Dialog soll sich durch den Musikknopf nicht schließen.
      onPointerDown={e => e.stopPropagation()}
      onMouseDown={e => e.preventDefault()}
    >
      {/* Zuerst der Schalter: Er bleibt so beim Ein- und Ausschalten an derselben Stelle. */}
      <Button variant="ghost" size="icon" onClick={toggleMusic} title={label} aria-label={label} aria-pressed={playing}
        className="h-10 w-10 rounded-full">
        {playing ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </Button>
      {playing && skip(-1, t('music.previous'), SkipBack)}
      {playing && skip(1, t('music.next'), SkipForward)}
      {playing && (
        <div className="hidden max-w-[180px] items-center gap-1.5 overflow-hidden px-2 sm:flex">
          <Music2 className="h-3.5 w-3.5 shrink-0 animate-pulse text-primary" />
          <span className="truncate text-xs font-medium text-foreground" title={title}>{title}</span>
          <span className="shrink-0 text-[10px] text-muted-foreground">{trackIndex + 1}/{PLAYLIST.length}</span>
        </div>
      )}
    </div>
  );
};
