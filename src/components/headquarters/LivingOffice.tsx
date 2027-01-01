import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useBackLayer } from "@/hooks/useBackLayer";
import { formatters } from "@/lib/i18n";
import { type Headquarters, headquartersOf } from "@/lib/game/Headquarters";
import type { GameState } from "@/lib/game/NewGame";
import { castOf, doingOf, type Identity } from "./cast";
import { type Actor, loadAssets, Office } from "./office";
import { type Assets, sceneOf } from "./plan";

/** Nur was die Szene ändert; sonst begänne sie nach jeder Entscheidung von vorn. */
const keyOf = (h: Headquarters) => JSON.stringify([h.stage, h.stage === "workshop" && h.workforce, h.era, h.stock, h.wings]);

function useAssets() {
  const [assets, setAssets] = useState<Assets | null>(null);
  useEffect(() => {
    let here = true;
    loadAssets().then(a => here && setAssets(a), () => { /* ohne Netz bleibt die Fläche leer */ });
    return () => { here = false; };
  }, []);
  return assets;
}

const useStill = () => {
  const [still, setStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)"), change = () => setStill(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return still;
};

interface ViewProps { game: GameState; banner?: boolean; onOffice?: (office: Office | null) => void; label: string }

/** Die Leinwand. Läuft nur, solange sie zu sehen ist. */
const OfficeView = ({ game, banner = false, onOffice, label }: ViewProps) => {
  const canvas = useRef<HTMLCanvasElement>(null), assets = useAssets(), still = useStill();
  const [ready, setReady] = useState(false);
  const house = headquartersOf(game), key = keyOf(house), name = game.company.name;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => assets && sceneOf(house, assets), [assets, key]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !assets || !scene) return;
    setReady(false);
    const office = new Office(el, scene, assets, name, { banner, still, onReady: () => setReady(true) });
    let seen = true;
    const run = () => { if (seen && !document.hidden) office.start(); else office.pauseRun(); };
    const eye = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; run(); });
    const size = new ResizeObserver(() => office.resized());
    eye.observe(el); size.observe(el);
    document.addEventListener("visibilitychange", run);
    run();
    onOffice?.(office);
    return () => { onOffice?.(null); document.removeEventListener("visibilitychange", run); eye.disconnect(); size.disconnect(); office.stop(); };
  }, [assets, scene, name, banner, still, onOffice]);

  return <canvas ref={canvas} role="img" aria-label={label} className={`block h-full w-full transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"} ${banner ? "" : "touch-none cursor-grab active:cursor-grabbing"}`} />;
};

/** Kopf der Firmenseite: ein lebendiger Ausschnitt. Ganz zur Zierde, der Knopf darum trägt den Namen. */
export const HeadquartersBanner = ({ game }: { game: GameState }) => (
  <span aria-hidden className="relative block h-40 overflow-hidden bg-background md:h-64">
    <OfficeView game={game} banner label="" />
    <span className="absolute inset-0 bg-gradient-to-b from-transparent from-60% to-background" />
  </span>
);

const ICON = "flex h-11 w-11 items-center justify-center rounded-md border bg-card/90 text-foreground";

/** Zum Umsehen: ziehen, zoomen, Leute antippen. */
export const HeadquartersCanvas = ({ game }: { game: GameState }) => {
  const { t } = useTranslation(["ui", "common", "economy"]);
  const [office, setOffice] = useState<Office | null>(null), [full, setFull] = useState(false);
  const [chosen, setChosen] = useState<{ office: Office; id: string; doing: string } | null>(null);
  const house = headquartersOf(game), staff = game.staff;
  const cast = useMemo(() => castOf(office?.actors ?? [], staff ?? []), [office, staff]);
  const fingers = useRef(new Map<number, [number, number]>()), moved = useRef(0), frame = useRef<HTMLDivElement>(null);
  useBackLayer(full, () => setFull(false));

  // Während jemand ausgewählt ist, folgt die Zeile dem, was die Person gerade tut.
  const id = chosen?.office === office ? chosen?.id : undefined;
  useEffect(() => {
    const actor = office?.actors.find(a => a.id === id);
    if (!office || !actor) return;
    const timer = window.setInterval(() => setChosen({ office, id: actor.id, doing: doingOf(actor) }), 400);
    return () => window.clearInterval(timer);
  }, [office, id]);
  // React hört das Mausrad passiv ab; die Seite würde mitrollen.
  useEffect(() => {
    const el = frame.current;
    if (!el || !office) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); office.zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [office, full]);

  const choose = (actor: Actor | null) => { office?.watch(actor); setChosen(office && actor && { office, id: actor.id, doing: doingOf(actor) }); };
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); if (fingers.current.size === 0) moved.current = 0; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); },
    onPointerMove: (e: React.PointerEvent) => {
      const before = fingers.current.get(e.pointerId);
      if (!before || !office) return;
      const now: [number, number] = [e.clientX, e.clientY], other = [...fingers.current].find(([pointer]) => pointer !== e.pointerId)?.[1];
      moved.current += Math.hypot(now[0] - before[0], now[1] - before[1]);
      if (other) {
        const r = e.currentTarget.getBoundingClientRect(), far = (p: [number, number]) => Math.max(1, Math.hypot(p[0] - other[0], p[1] - other[1]));
        office.zoom(far(now) / far(before), (now[0] + other[0]) / 2 - r.left, (now[1] + other[1]) / 2 - r.top);
      } else if (moved.current > 6) office.pan(now[0] - before[0], now[1] - before[1]);
      fingers.current.set(e.pointerId, now);
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (office && fingers.current.size === 1 && moved.current <= 6) { const r = e.currentTarget.getBoundingClientRect(); choose(office.pick(e.clientX - r.left, e.clientY - r.top)); }
      fingers.current.delete(e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); },
  };

  const who = (identity: Identity | undefined) =>
    !identity ? "" : "founder" in identity ? t("headquarters.you") : "staff" in identity ? `${identity.staff.name}, ${t(`economy:staff.rolesLabel.${identity.staff.role}`)}` : t(`headquarters.job.${identity.job}`);

  return (
    <div ref={frame} className={full ? "fixed inset-x-0 bottom-0 top-[var(--bar-top)] z-10 bg-background md:left-[13rem]" : "relative h-[min(58dvh,26rem)] overflow-hidden rounded-md bg-background"}>
      <div className="h-full w-full" {...handlers}>
        <OfficeView game={game} onOffice={setOffice} label={t("headquarters.view", { stage: t(`headquarters.stage.${house.stage}`), people: formatters.number(house.workforce) })} />
      </div>
      {chosen && id && (
        <p role="status" className={`pointer-events-none absolute ${full ? "bottom-4 left-4 md:bottom-7 md:left-7" : "bottom-2 left-2"} max-w-[calc(100%-6rem)] rounded-md border bg-card/95 px-3 py-2 text-sm leading-snug`}>
          <span className="block font-semibold">{who(cast.get(id))}</span>{t(`headquarters.doing.${chosen.doing}`)}
        </p>
      )}
      <div className={`absolute ${full ? "bottom-4 right-4 md:bottom-7 md:right-7" : "bottom-2 right-2"} grid gap-2`}>
        <button type="button" className={ICON} onClick={() => setFull(!full)} aria-label={t(full ? "common:close" : "headquarters.fullscreen")}>{full ? <X className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}</button>
        <button type="button" className={ICON} onClick={() => office?.zoom(1.4)} aria-label={t("headquarters.zoomIn")}><Plus className="h-5 w-5" /></button>
        <button type="button" className={ICON} onClick={() => office?.zoom(1 / 1.4)} aria-label={t("headquarters.zoomOut")}><Minus className="h-5 w-5" /></button>
      </div>
    </div>
  );
};
