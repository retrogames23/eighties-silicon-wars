/**
 * Leben im Firmensitz: lädt die Bilder, bewegt die Leute und zeichnet alles auf eine Leinwand.
 * Läuft nur, solange die Ansicht zu sehen ist; wer weniger Bewegung wünscht, bekommt ein stehendes Bild.
 */
import {
  AISLE, type Assets, bodyOf, isCovered, nearness, type Person, type Point, project, type Scene, type Seat, type Still, wingStart,
} from "./plan";

const ROOT = "/hq/";
/** Bei neuen Bildern hochzählen: Sonst trifft ein altes Bild aus dem Browser-Cache auf die neuen Maße. */
const ART = 2;
/** Ein Doppelschritt in Metern und das Gehtempo in Metern je Sekunde; passt beides nicht zusammen, rutschen die Füße. */
const STEP = 1.06, WALK_SPEED = 0.98;
/** Dauer einer Schleife in Sekunden. */
const secondsOf = (loop: string, frames: number) => loop.startsWith("geh") ? STEP / WALK_SPEED : loop === "dreh" ? 1.05 : loop === "loet" ? 4 : frames === 1 ? 1 : 3;
const KEEP_MS = 9000;
const BUBBLES = ["kaffee", "disk", "idee", "geld", "chip"] as const;
type Bubble = (typeof BUBBLES)[number];

export interface Actor {
  id: string;
  person: Person;
  look: number;
  wing: number;
  seat?: Seat;
  pos: Point;
  loop: string;
  t: number;
  backwards?: boolean;
  busy: boolean;
  bubble?: { icon: Bubble; age: number; life: number };
  before?: { loop: string; t: number; pos: Point };
  mix: number;
  life: Generator<number | (() => boolean), void, void>;
  wait: number | (() => boolean);
}

const between = (a: number, b: number) => a + Math.random() * (b - a);
const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Ersatzfarben für Blau und Türkis: Rot und Grün für Hemden und Blusen, Grau und Braun für Anzüge. */
const DYES: Record<number, (r: number, g: number, b: number) => [number, number, number]> = {
  1: (r, g, b) => [b, (r + g) / 2, (r + g) / 2],
  2: (r, g, b) => [(r * 2 + g) / 3, (g + b) / 2, r],
  3: (r, g, b) => { const l = (r + 2 * g + b) / 4; return [l, l, l * 1.03]; },
  4: (r, g, b) => { const l = (r + 2 * g + b) / 4; return [l * 1.25, l, l * 0.74]; },
};
/** Anzüge bekommen gedeckte Farben; bei Leuten in Jeans wechselt nur das Oberteil (`DENIM`). */
const SUIT = 2, DENIM = 4;
const dyeOf = (person: Person, look: number): number => look === 0 ? 0 : person === "e" ? look + SUIT : person === "c" || person === "j" ? look + DENIM : look;

/** Dieselbe Figur in anderer Kleidung, damit sich in großen Firmen niemand doppelt. */
function recolour(source: ImageBitmap, look: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width; canvas.height = source.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height), d = image.data, denim = look > DENIM, dye = DYES[denim ? look - DENIM : look];
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (d[i + 3] === 0 || b < r + 12 || g < r - 6 || (denim && b > g + 8)) continue;
    [d[i], d[i + 1], d[i + 2]] = dye(r, g, b);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

type Picture = ImageBitmap | HTMLCanvasElement;
const blobs = new Map<string, Promise<Blob>>();
const fetchBlob = (key: string) => {
  let blob = blobs.get(key);
  if (!blob) {
    blob = fetch(`${ROOT}${key}.webp?v=${ART}`).then(r => { if (!r.ok) throw new Error(key); return r.blob(); });
    blob.catch(() => blobs.delete(key));
    blobs.set(key, blob);
  }
  return blob;
};
let assets: Promise<Assets> | null = null;
export const loadAssets = (): Promise<Assets> => {
  assets ??= fetch(`${ROOT}daten.json`, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error("daten"); return r.json() as Promise<Assets>; });
  assets.catch(() => { assets = null; });
  return assets;
};

export interface Options {
  /** Kopfzeile: fährt von selbst mit, lässt sich nicht verschieben, halb so viele Bilder je Sekunde. */
  banner: boolean;
  still: boolean;
  onReady?: () => void;
}

export class Office {
  readonly actors: Actor[] = [];
  camera = { x: 0, y: 0, zoom: 1 };
  private follow: Actor | null = null;
  private width = 1;
  private height = 1;
  private ratio = 1;
  /** Höchstens so viele Bildpunkte je CSS-Pixel; sinkt auf Geräten, die nicht mitkommen. */
  private sharpness = 2;
  private slow = 0;
  private frame = 0;
  private last = 0;
  private ready = false;
  private stopped = false;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pictures = new Map<string, { picture?: Picture; used: number; keep: boolean }>();
  private readonly folder: string;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly scene: Scene, private readonly data: Assets, private readonly name: string, private readonly options: Options) {
    this.ctx = canvas.getContext("2d")!;
    this.folder = scene.folder;
    for (const seat of scene.seats) {
      const actor = this.add({ id: seat.id, person: seat.person, look: seat.look, wing: seat.wing, seat, pos: bodyOf(seat), loop: seat.does[0][0] });
      actor.life = this.work(actor, seat);
      actor.t = Math.random() * 3;
    }
    for (const walk of scene.walks) walk.walkers.forEach(({ person, look }, i) => {
      const lane = walk.walkers.length > 1 ? (i ? 0.25 : -0.25) : 0, from = any(walk.stops);
      const actor = this.add({ id: `walk-${walk.wing}-${i}`, person, look, wing: walk.wing, pos: [from[0], from[1] + lane], loop: this.pause(person) });
      actor.life = this.stroll(actor, walk.stops, lane);
    });
    for (const s of [...scene.ground, ...scene.rooms]) this.need(s.key, true);
    for (const b of BUBBLES) this.need(`blase/${b}`, true);
    this.resize();
    this.home();
  }

  private add(a: Pick<Actor, "id" | "person" | "look" | "wing" | "seat" | "pos" | "loop">): Actor {
    const actor: Actor = { ...a, look: dyeOf(a.person, a.look), t: 0, mix: 1, busy: false, wait: 0, life: (function* () { /* folgt gleich */ })() };
    this.actors.push(actor);
    return actor;
  }

  // ---- Bilder -------------------------------------------------------------

  private need(key: string, keep: boolean, look = 0): Picture | undefined {
    const id = look ? `${key}#${look}` : key;
    let entry = this.pictures.get(id);
    if (!entry) {
      entry = { used: 0, keep };
      this.pictures.set(id, entry);
      const mine = entry;
      fetchBlob(key).then(blob => createImageBitmap(blob)).then(bitmap => {
        if (this.stopped || this.pictures.get(id) !== mine) { bitmap.close(); return; }
        if (look) { mine.picture = recolour(bitmap, look); bitmap.close(); } else mine.picture = bitmap;
        if (this.options.still) this.draw();
      }).catch(() => { window.setTimeout(() => this.pictures.get(id) === mine && this.pictures.delete(id), 4000); });
    }
    entry.used = this.last;
    return entry.picture;
  }

  private sweep() {
    for (const [id, e] of this.pictures) {
      if (e.keep || !e.picture || this.last - e.used < KEEP_MS) continue;
      if ("close" in e.picture) e.picture.close();
      this.pictures.delete(id);
    }
  }

  private loopKey = (a: Actor, loop: string) => `${this.folder}/${a.person}_${loop}`;
  private has = (person: Person, loop: string) => `${this.folder}/${person}_${loop}` in this.data.seq;
  private pause = (person: Person) => ["hoer50", "hoer270"].find(l => this.has(person, l)) ?? "geh0";

  // ---- Verhalten ----------------------------------------------------------

  private play(a: Actor, loop: string, t = 0, backwards = false) {
    if (a.loop === loop && !backwards) return;
    a.before = { loop: a.loop, t: a.t, pos: a.pos };
    a.loop = loop; a.t = t; a.backwards = backwards; a.mix = 0;
  }
  /** Wer außerhalb des Bildes ist, wartet nicht auf Bilder; so lädt nur, was man auch sieht. */
  private loaded = (a: Actor, loop: string) => () => !this.has(a.person, loop) || !this.near(a) || !!this.need(this.loopKey(a, loop), false, a.look);
  private near(a: Actor): boolean { const k = this.scene.ppm, [x, y] = this.at(a.pos); return this.visible(x - 2.5 * k, y - 3.5 * k, 5 * k, 5 * k); }
  private say(a: Actor, icon: Bubble, life = 2.6) { a.bubble = { icon, age: 0, life }; }

  private *work(a: Actor, seat: Seat): Actor["life"] {
    yield between(0, 4);
    for (let i = 0; ; i++) {
      const [loop, from, to] = seat.does[i % seat.does.length];
      if (this.has(a.person, loop)) { yield this.loaded(a, loop); if (!a.busy) this.play(a, loop); }
      if (/red/.test(loop)) this.say(a, any(["idee", "geld", "disk"] as const));
      const until = between(from, to);
      for (let t = 0; t < until && !a.busy; t += 0.5) yield 0.5;
      if (seat.job === "bench" && Math.random() < 0.5) this.say(a, "chip", 2.2);
      yield () => !a.busy;
    }
  }

  private *stroll(a: Actor, stops: Point[], lane: number): Actor["life"] {
    const aisle = wingStart(a.wing) * (this.scene.folder === "garage" ? 0 : 1) + AISLE + lane;
    yield between(1, 5);
    for (;;) {
      const visits = this.actors.filter(o => o.seat?.guest && o.wing === a.wing && !o.busy && this.canTalk(a, o));
      if (this.scene.folder === "garage" && Math.random() < 0.25) {
        yield* this.walk(a, [-0.75, aisle]); yield* this.walk(a, [-0.75, 2.96]);
        yield this.loaded(a, "kaffee"); this.play(a, "kaffee"); yield 6; yield* this.walk(a, [-0.75, aisle]);
      } else if (visits.length && Math.random() < 0.6) {
        const other = any(visits), [x, y] = other.seat!.guest!;
        yield* this.walk(a, [x, aisle]); yield* this.walk(a, [x, y]);
        yield* this.talk(a, other);
        yield* this.walk(a, [x, aisle]);
      } else {
        const stop = any(stops);
        yield* this.walk(a, [stop[0], aisle]);
        yield this.loaded(a, this.pause(a.person)); this.play(a, this.pause(a.person)); yield between(2, 5);
      }
    }
  }

  private answers = (o: Actor) => this.has(o.person, "red180") ? "180" : this.has(o.person, "dreh") ? "" : null;
  private canTalk = (a: Actor, o: Actor) => this.answers(o) !== null && this.has(a.person, `red${o.seat!.facing}`);

  private *talk(a: Actor, other: Actor): Actor["life"] {
    const side = other.seat!.facing, seated = this.answers(other)!;
    for (const [who, loop] of [[a, `red${side}`], [a, `hoer${side}`], [other, `red${seated}`], [other, `hoer${seated}`]] as const) yield this.loaded(who, loop);
    if (other.busy) return;
    other.busy = true;
    const usual = other.loop, turns = seated === "";
    this.play(a, `hoer${side}`);
    if (turns) { yield this.loaded(other, "dreh"); this.play(other, "dreh"); yield 1.05; }
    for (let i = 0; i < 3; i++) {
      const [speaker, listener] = i % 2 ? [other, a] : [a, other];
      this.play(speaker, `red${speaker === a ? side : seated}`); this.play(listener, `hoer${listener === a ? side : seated}`);
      this.say(speaker, any(["kaffee", "disk", "idee", "geld"] as const));
      yield between(3, 4.2);
    }
    if (turns) { this.play(other, "dreh", 1.05, true); yield 1.05; }
    this.play(other, usual);
    other.busy = false;
  }

  private *walk(a: Actor, to: Point): Actor["life"] {
    const from = a.pos, dx = to[0] - from[0], dy = to[1] - from[1], length = Math.hypot(dx, dy);
    if (length < 0.02) return;
    const loop = `geh${Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0}`;
    yield this.loaded(a, loop);
    this.play(a, loop, a.loop.startsWith("geh") ? a.t : 0);
    for (let gone = 0; gone < length;) {
      yield 0;
      gone = Math.min(length, gone + this.delta * WALK_SPEED);
      a.pos = [from[0] + (dx * gone) / length, from[1] + (dy * gone) / length];
    }
  }

  private delta = 0;
  private live(a: Actor, dt: number) {
    a.t += a.backwards ? -dt : dt;
    a.mix = Math.min(1, a.mix + dt * 6);
    if (a.bubble && (a.bubble.age += dt) > a.bubble.life) a.bubble = undefined;
    if (typeof a.wait === "number") { a.wait -= dt; if (a.wait > 0) return; } else if (!a.wait()) return;
    this.delta = dt;
    a.wait = a.life.next().value ?? 1;
  }

  // ---- Zeichnen -----------------------------------------------------------

  private at = (p: Point): [number, number] => { const [x, y] = project(p); return [x * this.scene.ppm, y * this.scene.ppm]; };

  /** `lap` lässt Bodenfelder überlappen, sonst bliebe zwischen ihnen eine Naht. */
  private still(s: Still, lap = 0) {
    const [x, y] = this.at(s.at), [w, h, dx, dy] = s.box;
    if (!this.visible(x + dx, y + dy, w, h)) return;
    const picture = this.need(s.key, true);
    if (picture) this.ctx.drawImage(picture, x + dx - lap, y + dy - lap, w + 2 * lap, h + 2 * lap);
  }

  private visible(x: number, y: number, w: number, h: number): boolean {
    const { zoom } = this.camera, hw = this.width / 2 / zoom, hh = this.height / 2 / zoom;
    return x < this.camera.x + hw && x + w > this.camera.x - hw && y < this.camera.y + hh && y + h > this.camera.y - hh;
  }

  /** Ein Bild der Schleife, weich zum nächsten überblendet. */
  private loop(a: Actor, loop: string, t: number, pos: Point, alpha: number): boolean {
    const key = this.loopKey(a, loop), info = this.data.seq[key];
    if (!info) return false;
    const [frames, columns, w, h, dx, dy] = info, once = loop === "dreh", [x, y] = this.at(a.seat ? a.seat.at : pos);
    if (!this.visible(x + dx, y + dy, w, h)) return true;
    const picture = this.need(key, false, a.look);
    if (!picture) return false;
    const f = (t / secondsOf(loop, frames)) * frames, whole = Math.floor(f), part = f - whole;
    const draw = (i: number, opacity: number) => {
      const n = once ? Math.max(0, Math.min(frames - 1, i)) : ((i % frames) + frames) % frames;
      this.ctx.globalAlpha = opacity;
      this.ctx.drawImage(picture, (n % columns) * w, Math.floor(n / columns) * h, w, h, x + dx, y + dy, w, h);
    };
    draw(whole, alpha);
    if (part > 0.03) draw(whole + 1, alpha * part);
    this.ctx.globalAlpha = 1;
    return true;
  }

  private actor(a: Actor) {
    const standing = !!this.need(this.loopKey(a, a.loop), false, a.look);
    if (a.before && (a.mix < 1 || !standing)) { if (this.loop(a, a.before.loop, a.before.t, a.loop.startsWith("geh") && a.before.loop.startsWith("geh") ? a.pos : a.before.pos, 1) && !standing) return; }
    this.loop(a, a.loop, a.t, a.pos, a.before ? a.mix : 1);
    if (a.mix >= 1) a.before = undefined;
  }

  private sign() {
    const { sign } = this.scene;
    if (!sign || !this.name) return;
    const { ctx } = this, k = this.scene.ppm, [x, y] = this.at(sign), [ax, ay] = project([1, 0, 0]), [bx, by] = project([0, 0, -1]);
    ctx.save();
    ctx.transform(ax, ay, bx, by, x, y);
    ctx.font = `${0.3 * k}px Michroma, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const fit = Math.min(1, (1.68 * k) / Math.max(1, ctx.measureText(this.name).width));
    ctx.scale(fit, fit);
    ctx.fillStyle = "rgba(40,20,8,.55)"; ctx.fillText(this.name, 2, 3);
    ctx.fillStyle = "#f3d9a0"; ctx.fillText(this.name, 0, 0);
    ctx.restore();
  }

  headOf = (a: Actor): [number, number] => this.at([a.pos[0], a.pos[1], a.seat && !/loet|mont|bank|red50|red270|hoer50|hoer270/.test(a.seat.does[0][0]) ? 1.45 : 1.95]);

  private bubbleOf(a: Actor) {
    if (!a.bubble) return;
    const picture = this.need(`blase/${a.bubble.icon}`, true);
    if (!picture) return;
    const { age, life } = a.bubble, grow = Math.min(1, age / 0.18) * Math.min(1, Math.max(0, (life - age) / 0.15));
    const size = Math.max(0.5 * this.scene.ppm, 30 / this.camera.zoom) * grow * (1.12 - 0.12 * grow), [x, y] = this.headOf(a);
    this.ctx.drawImage(picture, x - size * 0.1, y - size + Math.sin(age * 3) * 2, size, size);
  }

  private draw() {
    const { ctx, scene } = this, { x, y, zoom } = this.camera, s = zoom * this.ratio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s, 0, 0, s, (this.width / 2 - x * zoom) * this.ratio, (this.height / 2 - y * zoom) * this.ratio);
    ctx.imageSmoothingQuality = this.sharpness === 2 ? "high" : "low";
    for (const g of scene.ground) this.still(g, 1.5);
    const wings = Math.max(1, ...scene.seats.map(seat => seat.wing + 1));
    for (let wing = wings - 1; wing >= 0; wing--) {
      const mine = scene.folder === "garage" ? scene.rooms : scene.rooms.filter(r => Math.abs(r.at[1] - wingStart(wing)) < 1);
      for (const r of mine) if (!r.cover) this.still(r);
      if (wing === 0) this.sign();
      const people = this.actors.filter(a => a.wing === wing).sort((a, b) => nearness(a.pos) - nearness(b.pos));
      // Jedes Möbelstück kommt nach der letzten Person, die dahinter steht.
      const after = new Map<number, Still[]>();
      for (const r of mine) {
        if (!r.cover) continue;
        let last = -1;
        people.forEach((p, i) => { if (isCovered(r.cover!, p.pos, !!p.seat)) last = i; });
        if (last >= 0) after.set(last, [...(after.get(last) ?? []), r]);
      }
      people.forEach((p, i) => { this.actor(p); for (const r of after.get(i) ?? []) this.still(r); });
    }
    for (const a of this.actors) this.bubbleOf(a);
    if (!this.ready && scene.rooms.every(r => r.cover || this.pictures.get(r.key)?.picture || !this.onScreen(r))) { this.ready = true; this.options.onReady?.(); }
  }
  private onScreen = (s: Still) => { const [x, y] = this.at(s.at); return this.visible(x + s.box[2], y + s.box[3], s.box[0], s.box[1]); };

  // ---- Kamera -------------------------------------------------------------

  private extent() {
    const { x0, y0, x1, y1 } = this.scene.bounds, points = ([[x0, y0], [x1, y0], [x0, y1, 2.6], [x1, y1, 2.6], [x0, y1], [x1, y1]] as Point[]).map(this.at);
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }

  /** Anfangsansicht: im Kopf ein Raum in voller Höhe, sonst die ganze Firma oder so viel, dass man Leute erkennt. */
  home() {
    const e = this.extent(), k = this.scene.ppm, garage = this.scene.folder === "garage";
    const start = this.at(garage ? (this.scene.bounds.x1 > 1 ? [1.2, 1.7, 0.9] : [-2.2, 1.7, 0.9]) : [2.9, 1.9, 1]);
    if (this.options.banner) this.camera.zoom = this.height / ((garage ? 5.3 : 5.1) * k);
    else {
      const whole = Math.min(this.width / (e.right - e.left), this.height / (e.bottom - e.top)), readable = Math.min(this.height / (8.5 * k), this.width / (6 * k));
      this.camera.zoom = Math.max(whole, readable);
    }
    this.camera.x = start[0]; this.camera.y = start[1];
    this.limit();
  }

  private limit() {
    const e = this.extent(), c = this.camera, w = e.right - e.left, h = e.bottom - e.top;
    const least = this.options.banner ? 0 : Math.min(this.width / w, this.height / h) * 0.95;
    c.zoom = Math.max(least, Math.min(1.8, c.zoom));
    const hw = this.width / 2 / c.zoom, hh = this.height / 2 / c.zoom;
    c.x = hw * 2 > w ? (e.left + e.right) / 2 : Math.max(e.left + hw, Math.min(e.right - hw, c.x));
    if (!this.options.banner) c.y = hh * 2 > h ? (e.top + e.bottom) / 2 : Math.max(e.top + hh, Math.min(e.bottom - hh, c.y));
  }

  /** Die Ansicht folgt dieser Person, bis man sie wieder verschiebt. */
  watch(actor: Actor | null) { this.follow = actor; }

  pan(dx: number, dy: number) { this.follow = null; this.camera.x -= dx / this.camera.zoom; this.camera.y -= dy / this.camera.zoom; this.limit(); this.redraw(); }

  zoom(factor: number, cx = this.width / 2, cy = this.height / 2) {
    const c = this.camera, x = c.x + (cx - this.width / 2) / c.zoom, y = c.y + (cy - this.height / 2) / c.zoom;
    c.zoom *= factor; this.limit();
    c.x = x - (cx - this.width / 2) / c.zoom; c.y = y - (cy - this.height / 2) / c.zoom;
    this.limit(); this.redraw();
  }

  /** Wer ist an dieser Stelle der Ansicht? */
  pick(cx: number, cy: number): Actor | null {
    const c = this.camera, x = c.x + (cx - this.width / 2) / c.zoom, y = c.y + (cy - this.height / 2) / c.zoom, reach = Math.max(0.55 * this.scene.ppm, 26 / c.zoom);
    let best: Actor | null = null, near = reach;
    for (const a of this.actors) {
      const [hx, hy] = this.headOf(a), d = Math.hypot((hx - x) * 1.2, (hy + 0.45 * this.scene.ppm - y) * 0.8);
      if (d < near) { near = d; best = a; }
    }
    return best;
  }

  private glide(dt: number) {
    const target = this.options.banner ? this.actors.find(a => !a.seat && a.wing === 0) : this.follow;
    if (!target) return;
    const [x, y] = this.at([target.pos[0], this.options.banner ? bannerLine(this.scene) : target.pos[1], 1]), k = 1 - Math.exp(-dt * (this.options.banner ? 0.9 : 3));
    this.camera.x += (x - this.camera.x) * k; this.camera.y += (y - this.camera.y) * k;
    this.limit();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, r.width); this.height = Math.max(1, r.height);
    this.ratio = Math.min(this.sharpness, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.ratio); this.canvas.height = Math.round(this.height * this.ratio);
  }
  resized() { const before = this.width; this.resize(); if (Math.abs(before - this.width) > 1) this.home(); else this.limit(); this.redraw(); }

  // ---- Lauf ---------------------------------------------------------------

  private redraw() { if (!this.frame) this.draw(); }

  start() {
    if (this.frame || this.stopped) return;
    if (this.options.still) { this.draw(); return; }
    this.last = performance.now();
    let drawn = 0, swept = this.last;
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      if (this.options.banner && now - drawn < 30) return;
      const gap = now - this.last, dt = Math.min(0.06, gap / 1000);
      this.slow = gap > 45 ? this.slow + 1 : Math.max(0, this.slow - 1);
      if (this.slow > 25 && this.sharpness > 1) { this.slow = 0; this.sharpness = Math.max(1, this.sharpness - 0.5); this.resize(); }
      this.last = now; drawn = now;
      for (const a of this.actors) this.live(a, dt);
      this.glide(dt);
      this.draw();
      if (now - swept > 3000) { swept = now; this.sweep(); }
    };
    this.frame = requestAnimationFrame(tick);
  }

  pauseRun() { cancelAnimationFrame(this.frame); this.frame = 0; }

  stop() {
    this.pauseRun();
    this.stopped = true;
    for (const { picture } of this.pictures.values()) if (picture && "close" in picture) picture.close();
    this.pictures.clear();
  }
}

/** So weit hinten liegt im Kopf die Bildmitte: auf Höhe der Tische. */
const bannerLine = (scene: Scene) => (scene.folder === "garage" ? 1.7 : 1.9);
