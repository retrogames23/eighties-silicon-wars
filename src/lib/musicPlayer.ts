// Hintergrundmusik: ein Player für die ganze App, unabhängig von der Seite.
// Die Lautstärke läuft über Web Audio, denn auf iPhone und iPad ist
// `audio.volume` wirkungslos: Dort gäbe es sonst nur harte Schnitte.
import midnightSaveFile from '@/assets/Midnight_Save_File.mp3.asset.json';
import { STORAGE_KEYS } from '@/lib/constants';

/** `gain` gleicht die Lautheit an; Quellen und Bau der Stücke: scripts/musik-bauen.py */
export const PLAYLIST = [
  { src: '/audio/neon-dreams.mp3', title: 'Neon Dreams', gain: 1 },
  { src: '/audio/virtual-dreamscape.mp3', title: 'Virtual Dreamscape', gain: 1 },
  { src: '/audio/digital-dreamscape.mp3', title: 'Digital Dreamscape', gain: 1 },
  { src: midnightSaveFile.url, title: 'Midnight Save File', gain: 0.54 },
];

const VOLUME = 0.35;
/** So viele Sekunden vor dem Ende setzt das nächste Stück leise ein; das alte klingt ganz aus. */
export const OVERLAP_S = 2;
const PRELOAD_S = 20;
const FADE_IN_S = 2.5;
const SKIP_S = 1.2;
const SWITCH_S = 0.6;

/** Verlauf mit gleichbleibender Gesamtlautstärke, wenn ein Stück geht und eines kommt. */
export const fadeCurve = (from: number, to: number, steps = 32): Float32Array =>
  Float32Array.from({ length: steps }, (_, i) => {
    const a = (i / (steps - 1)) * (Math.PI / 2);
    return to >= from ? from + (to - from) * Math.sin(a) : to + (from - to) * Math.cos(a);
  });

export type EndPhase = 'play' | 'preload' | 'next';
export const phaseAt = (currentTime: number, duration: number): EndPhase => {
  if (!Number.isFinite(duration) || duration <= 0) return 'play';
  const left = duration - currentTime;
  return left <= OVERLAP_S ? 'next' : left <= PRELOAD_S ? 'preload' : 'play';
};

export interface MusicState { playing: boolean; trackIndex: number }
interface Deck { audio: HTMLAudioElement; gain: GainNode; track: number; stop?: number }

let state: MusicState = { playing: false, trackIndex: 0 };
const listeners = new Set<() => void>();
const publish = (change: Partial<MusicState>) => {
  state = { ...state, ...change };
  listeners.forEach(l => l());
};
export const getMusicState = () => state;
export const subscribeMusic = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

const readWanted = () => {
  try { return localStorage.getItem(STORAGE_KEYS.MUSIC_ENABLED) !== 'false'; } catch { return true; }
};
const saveWanted = (on: boolean) => {
  try { localStorage.setItem(STORAGE_KEYS.MUSIC_ENABLED, String(on)); } catch { /* gesperrter Speicher */ }
};

let wanted = true;
let ctx: AudioContext | null = null;
let decks: Deck[] = [];
let active = 0;
let failures = 0;
let unlocked = false;

const wrap = (i: number) => (i + PLAYLIST.length) % PLAYLIST.length;

const fade = (deck: Deck, to: number, seconds: number, thenPause = false) => {
  const g = deck.gain.gain, now = ctx!.currentTime, from = g.value;
  window.clearTimeout(deck.stop);
  g.cancelScheduledValues(now);
  g.setValueCurveAtTime(fadeCurve(from, to), now, seconds);
  if (thenPause) deck.stop = window.setTimeout(() => deck.audio.pause(), seconds * 1000 + 50);
};

const load = (deck: Deck, track: number) => {
  if (deck.track === track) return;
  deck.track = track;
  deck.audio.src = PLAYLIST[track].src;
};

const playOn = async (index: number, track: number, fadeIn: number): Promise<boolean> => {
  const deck = decks[index];
  window.clearTimeout(deck.stop);
  load(deck, track);
  try {
    await deck.audio.play();
  } catch {
    return false;
  }
  if (!wanted) { deck.audio.pause(); return false; }
  fade(deck, VOLUME * PLAYLIST[track].gain, fadeIn);
  return true;
};

let changing = false;
const change = async (track: number, natural: boolean) => {
  if (changing) return;
  changing = true;
  const old = decks[active], next = 1 - active;
  decks[next].audio.pause();
  load(decks[next], track);
  if (decks[next].audio.readyState > 0) decks[next].audio.currentTime = 0;
  const ok = await playOn(next, track, natural ? FADE_IN_S : SKIP_S);
  changing = false;
  if (!wanted) return;
  if (!ok) {
    // Datei fehlt oder Netz weg: das übernächste Stück versuchen, aber nicht endlos.
    decks[next].track = -1;
    if (++failures < PLAYLIST.length) return change(wrap(track + 1), natural);
    if (old.audio.paused || old.audio.ended) publish({ playing: false });
    return;
  }
  failures = 0;
  active = next;
  if (!natural) fade(old, 0, SKIP_S, true);
  publish({ trackIndex: track, playing: true });
};

const build = (): boolean => {
  if (ctx) return true;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return false;
  const ac = new Ctor();
  ctx = ac;
  decks = [0, 1].map(i => {
    const audio = new Audio();
    audio.preload = 'auto';
    const gain = ac.createGain();
    gain.gain.value = 0;
    ac.createMediaElementSource(audio).connect(gain).connect(ac.destination);
    const deck: Deck = { audio, gain, track: -1 };
    audio.addEventListener('timeupdate', () => {
      if (!wanted || i !== active || changing) return;
      const phase = phaseAt(audio.currentTime, audio.duration);
      if (phase === 'preload') load(decks[1 - i], wrap(deck.track + 1));
      if (phase === 'next' && failures < PLAYLIST.length) void change(wrap(deck.track + 1), true);
    });
    audio.addEventListener('ended', () => {
      if (!wanted || i !== active || changing) return;
      failures = 0;
      void change(wrap(deck.track + 1), true);
    });
    // Vom Gerät angehalten, etwa über die Medientaste oder einen Anruf
    audio.addEventListener('pause', () => {
      if (wanted && i === active && !audio.ended && !changing) publish({ playing: false });
    });
    return deck;
  });
  ac.addEventListener('statechange', () => {
    if (wanted && state.playing && ac.state !== 'running') {
      decks[active].audio.pause();
      waitForGesture();
    }
  });
  return true;
};

const start = async (): Promise<void> => {
  if (!build() || !ctx) return;
  // Beides ohne Umweg im Klick aufrufen, sonst lässt iOS den Ton nicht zu.
  const running = ctx.resume();
  const played = playOn(active, state.trackIndex, FADE_IN_S);
  if (!unlocked && navigator.userActivation?.hasBeenActive !== false) {
    // iOS erlaubt jedes Abspielelement einzeln: das zweite stumm mit freischalten.
    const other = decks[1 - active];
    load(other, wrap(state.trackIndex + 1));
    other.audio.play().then(() => { if (decks[active] !== other) other.audio.pause(); }).catch(() => undefined);
    unlocked = true;
  }
  const ok = await played;
  await Promise.race([running.catch(() => undefined), new Promise(r => setTimeout(r, 1500))]);
  if (!wanted) return;
  if (ok && ctx.state === 'running') {
    publish({ playing: true });
    return;
  }
  decks[active].audio.pause();
  publish({ playing: false });
  waitForGesture();
};

const GESTURES = ['pointerup', 'keydown'] as const;
let waiting = false;
const onGesture = (e: Event) => {
  // Der Musikknopf entscheidet selbst; sonst ginge die Musik an und mit demselben Klick wieder aus.
  if (e.target instanceof Element && e.target.closest('[data-music-toggle]')) return;
  stopWaiting();
  if (wanted) void start();
};
const stopWaiting = () => {
  waiting = false;
  GESTURES.forEach(g => window.removeEventListener(g, onGesture, true));
};
const waitForGesture = () => {
  if (waiting) return;
  waiting = true;
  GESTURES.forEach(g => window.addEventListener(g, onGesture, true));
};

let begun = false;
/** Beim Öffnen der Seite: startet, wenn der Browser es erlaubt, sonst mit der ersten Bedienung. */
export const initMusic = () => {
  if (begun) return;
  begun = true;
  wanted = readWanted();
  if (!wanted) return;
  if (navigator.userActivation?.hasBeenActive) void start();
  else waitForGesture();
};

export const toggleMusic = () => {
  stopWaiting();
  wanted = !state.playing;
  saveWanted(wanted);
  // Sofort anzeigen; schlägt der Start fehl, nimmt start() es zurück.
  if (wanted) { publish({ playing: true }); void start(); return; }
  decks.forEach(d => fade(d, 0, SWITCH_S, true));
  publish({ playing: false });
};

export const skipTrack = (step: number) => {
  if (!state.playing) return;
  failures = 0;
  void change(wrap(state.trackIndex + step), false);
};
