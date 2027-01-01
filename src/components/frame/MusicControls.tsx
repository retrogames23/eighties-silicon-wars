import { useEffect, useSyncExternalStore } from "react";
import { SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Knob } from "@/components/frame/Knob";
import { Button } from "@/components/ui/button";
import { PLAYLIST, getMusicState, initMusic, skipTrack, subscribeMusic, toggleMusic } from "@/lib/musicPlayer";

const useMusic = () => useSyncExternalStore(subscribeMusic, getMusicState);

/** Schalter in der Kopfzeile; bleibt auch bedienbar, wenn ein Fenster offen ist. */
export const MusicButton = ({ label: caption }: { label?: string }) => {
  const { t } = useTranslation("ui");
  const { playing } = useMusic();
  useEffect(initMusic, []);
  const label = t(playing ? "music.off" : "music.on");

  return (
    <Knob
      data-music-toggle label={caption} onClick={toggleMusic} title={label} aria-label={label} aria-pressed={playing}
      className="pointer-events-auto"
      // Ein offener Dialog soll sich durch den Musikknopf nicht schließen.
      onPointerDown={e => e.stopPropagation()}
      onMouseDown={e => e.preventDefault()}
    >
      {playing ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-60" />}
    </Knob>
  );
};

/** Titelwahl im Menü. */
export const TrackPicker = () => {
  const { t } = useTranslation("ui");
  const { playing, trackIndex } = useMusic();
  if (!playing) return null;
  return (
    <div className="flex items-center gap-1 pl-3">
      <span className="min-w-0 flex-1 truncate text-sm">{PLAYLIST[trackIndex].title}</span>
      <Button variant="ghost" size="icon" onClick={() => skipTrack(-1)} aria-label={t("music.previous")}><SkipBack /></Button>
      <Button variant="ghost" size="icon" onClick={() => skipTrack(1)} aria-label={t("music.next")}><SkipForward /></Button>
    </div>
  );
};
