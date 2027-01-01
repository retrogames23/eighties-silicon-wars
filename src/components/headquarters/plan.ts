/**
 * Aus dem Firmensitz wird eine Szene: Bilder, verdeckende Möbel, Plätze und Wege.
 * Ohne Zeichnen und ohne React, damit es sich testen lässt.
 * Maße in Metern: x nach rechts, y nach hinten, z nach oben; Blick und Licht wie beim Rendern der Bilder.
 */
import type { Headquarters, RoomKind, YardKind } from "@/lib/game/Headquarters";

export type Point = [number, number, number?];
/** Breite, Höhe und Lage eines Bildes zum Ursprung seines Raums, in Bildpunkten. */
export type Box = [number, number, number, number];
/** Bilder, Spalten, Breite, Höhe, x, y einer Bewegungsschleife. */
export type Loop = [number, number, number, number, number, number];
export interface Assets {
  ppm: { garage: number; figur: number };
  rooms: Record<string, { b: Box; v: Record<string, Box> }>;
  garage: { b: Box; v: Record<string, Box> };
  seq: Record<string, Loop>;
}

const TURN = (-36 * Math.PI) / 180, TILT = (29 * Math.PI) / 180;
const VIEW = [Math.sin(TURN) * Math.cos(TILT), -Math.cos(TURN) * Math.cos(TILT), Math.sin(TILT)];
const RIGHT = [Math.cos(TURN), Math.sin(TURN)];
const UP = [-VIEW[2] * RIGHT[1], VIEW[2] * RIGHT[0], VIEW[0] * RIGHT[1] - VIEW[1] * RIGHT[0]];
/** Meter → Meter im Bild (y nach unten). */
export const project = ([x, y, z = 0]: Point): [number, number] =>
  [x * RIGHT[0] + y * RIGHT[1], -(x * UP[0] + y * UP[1] + z * UP[2])];
/** Je größer, desto näher an der Kamera. */
export const nearness = ([x, y]: Point): number => x * VIEW[0] + y * VIEW[1];

export const ROOM = { width: 5.04, depth: 4.04, yard: 5.6 };
/** Weg durch die Türen, Abstand von der Vorderkante. */
export const AISLE = 1.2;

export type Person = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k";
export const WOMEN: Person[] = ["b", "d", "f", "h", "j"];

/** Fester Platz: wer dort sitzen oder stehen kann und was die Person dort tut. */
export interface Place {
  at: Point;
  who: Person[];
  /** Schleife → Dauer in Sekunden von/bis; die erste ist die übliche Arbeit. */
  does: [string, number, number][];
  /** Wo die Person ist, gemessen ab `at` (dem Tisch). */
  body: [number, number];
  /** Wo Besuch steht, und in welche Richtung er dort schaut (50 nach rechts, 270 nach links). */
  guest?: Point;
  facing?: 50 | 270;
  job: "office" | "phone" | "code" | "lead" | "bench" | "assembly" | "store" | "clean" | "reception";
}

/** Was vor Leuten steht, die hinter der Linie sind. `all` verdeckt auch die Person am Platz. */
interface Cover { x?: number; y?: number; all?: boolean }

interface RoomPlan {
  image: (h: Headquarters) => string;
  covers: Record<string, Cover>;
  places: Place[];
  /** Hier bleibt jemand kurz stehen. */
  stop?: Point;
}

const byEra = (name: string) => (h: Headquarters) => `${name}_${h.era === "early" ? "a" : "b"}`;
const only = (name: string) => () => name;
const DOOR: Record<string, Cover> = { vorn: { x: 0, all: true }, front: { y: 0.7 } };
/** Hinter dem Tisch mit Blick nach vorn, davor mit Blick zur Wand, oder schon am Ursprung des Bildes. */
const BEHIND: [number, number] = [0, 0.6], BEFORE: [number, number] = [0, -0.6], HERE: [number, number] = [0, 0];
const desk = (x: number, y: number, who: Person[], phone: boolean, job: Place["job"] = "office"): Place => ({
  at: [x, y], body: BEHIND, who, job, guest: [x + 1.0, y + 0.1], facing: 270,
  does: phone ? [["tel", 10, 20], ["tipp180", 8, 16]] : [["tipp180", 12, 30]],
});

export const ROOMS: Record<RoomKind, RoomPlan> = {
  reception: {
    image: byEra("empfang"), covers: { ...DOOR, theke: { y: 2.3, all: true } }, stop: [2.9, 1.5],
    places: [{ ...desk(2.9, 2.5, ["h", "f"], false, "reception"), guest: undefined }],
  },
  sales: {
    image: byEra("vertrieb"), covers: { ...DOOR, p1: { y: 2.55 }, p2: { y: 2.55 }, r_p1: { y: 2.55, all: true }, r_p2: { y: 2.55, all: true } }, stop: [2.4, AISLE],
    places: [desk(1.25, 2.55, ["e", "f"], true, "phone"), desk(3.55, 2.55, ["f", "e"], true, "phone")],
  },
  support: {
    image: byEra("support"), stop: [2.6, AISLE],
    covers: { ...DOOR, w0: { x: 1.78, all: true }, w1: { x: 3.33, all: true }, p1: { y: 2.6 }, p2: { y: 2.6 }, p3: { y: 2.6 }, r_p1: { y: 2.6, all: true }, r_p2: { y: 2.6, all: true }, r_p3: { y: 2.6, all: true } },
    places: [1.0, 2.55, 4.1].map((x, i) => ({ ...desk(x, 2.6, i === 1 ? ["f", "e"] : ["h", "d"], i === 1, "phone"), guest: undefined })),
  },
  boardroom: {
    image: only("konferenz_a"), covers: { ...DOOR, ktisch: { y: 2.1 } }, stop: [3.2, AISLE],
    places: [
      { at: [1.55, 2.28], body: BEHIND, who: ["e"], job: "lead", does: [["hoer180", 6, 12], ["red180", 5, 9]] },
      { at: [2.6, 2.28], body: BEHIND, who: ["f"], job: "lead", does: [["hoer180", 6, 12], ["red180", 5, 9]] },
      { at: [3.75, 2.45], body: HERE, who: ["c"], job: "lead", does: [["red270", 6, 12], ["hoer270", 5, 9]] },
    ],
  },
  development: {
    image: byEra("entwicklung"), covers: { ...DOOR, tischD: { y: 2.45 }, r_tischD: { y: 2.45, all: true } }, stop: [1.9, AISLE],
    places: [
      { at: [0, 0], body: [3.74, 1.75], who: ["b"], job: "code", does: [["tipp", 14, 30]], guest: [2.8, 2.05], facing: 50 },
      { ...desk(1.75, 2.45, ["d"], false, "code"), guest: [2.8, 2.55] },
    ],
  },
  lab: {
    image: only("labor_a"), covers: { ...DOOR, p1: { y: 2.1 } }, stop: [2.8, AISLE],
    places: [{ at: [1.5, 2.1], body: BEHIND, who: ["a"], job: "bench", does: [["loet", 20, 40]] }, { at: [3.75, 3.58], body: BEFORE, who: ["j"], job: "bench", does: [["bank", 20, 40]] }],
  },
  office: {
    image: byEra("grossraum"), covers: { ...DOOR, w0: { x: 0.1, all: true }, w1: { x: 2.6, all: true }, w2: { x: 4.72, all: true } }, stop: [2.4, AISLE],
    places: [{ at: [1.15, 3.1], body: BEFORE, who: ["g", "h"], job: "office", does: [["tipp0", 20, 40]] }, { at: [3.65, 3.1], body: BEFORE, who: ["h", "g"], job: "office", does: [["tipp0", 20, 40]] }],
  },
  software: {
    image: only("software_b"), covers: { ...DOOR, p1: { y: 2.55 }, p2: { y: 2.55 }, r_p1: { y: 2.55, all: true }, r_p2: { y: 2.55, all: true } }, stop: [2.4, AISLE],
    places: [desk(1.25, 2.55, ["d"], false, "code"), desk(3.55, 2.55, ["h", "e"], false, "code")],
  },
  chipLab: {
    image: only("chip_b"), covers: { ...DOOR, p1: { y: 2.7 }, r_p1: { y: 2.7, all: true } }, stop: [2.6, AISLE],
    places: [desk(3.7, 2.7, ["h", "d"], false, "code")],
  },
  cleanRoom: {
    image: only("reinraum_b"), covers: { ...DOOR, front: { y: 0.1 } },
    places: [1.2, 3.5].map(x => ({ at: [x, 3.3] as Point, body: BEFORE, who: ["k" as const], job: "clean" as const, does: [["bank", 20, 40]] as Place["does"] })),
  },
  assembly: {
    image: byEra("montage"), covers: { ...DOOR, band: { y: 2.15 } }, stop: [1.2, AISLE],
    places: [1.35, 2.95].map((x, i) => ({ at: [x, 2.15] as Point, body: BEHIND, who: (i ? ["j", "i"] : ["i", "j"]) as Person[], job: "assembly" as const, does: [["mont", 20, 40]] as Place["does"] })),
  },
  testing: {
    image: byEra("test"), covers: { ...DOOR, p1: { y: 1.95 }, r_p1: { y: 1.95, all: true } }, stop: [3.8, AISLE],
    places: [{ ...desk(2.5, 1.95, ["h", "d"], false), guest: [3.5, 2.05] }],
  },
  warehouse: {
    image: h => `lager_${h.stock}`, covers: { ...DOOR, packtisch: { y: 1.95 } }, stop: [2.6, AISLE],
    places: [{ at: [1.5, 1.95], body: BEHIND, who: ["i", "j"], job: "store", does: [["mont", 20, 40]] }],
  },
  canteen: {
    image: only("kantine_a"), covers: { ...DOOR, ktisch: { y: 2.25 }, kicker: { y: 2.15 } }, stop: [2.6, AISLE],
    places: [
      { at: [2.3, 2.85], body: HERE, who: ["f"], job: "office", does: [["red50", 4, 8], ["hoer50", 4, 8]] },
      { at: [2.95, 2.85], body: HERE, who: ["i", "e"], job: "office", does: [["hoer270", 4, 8], ["red270", 4, 8]] },
    ],
  },
};

const YARD_IMAGE: Record<YardKind, string[]> = {
  lawn: ["hof_rasen_a"], path: ["hof_weg_a"], parking: ["hof_park_a", "hof_park_b", "hof_park_0"], loading: ["hof_rampe_a"],
};

export interface Still { key: string; at: Point; box: Box; cover?: Cover & { base: Point } }
export interface Seat extends Place { id: string; wing: number; person: Person; look: number; room: RoomKind | null }
export const bodyOf = (p: Place): Point => [p.at[0] + p.body[0], p.at[1] + p.body[1]];
export interface Scene {
  ppm: number;
  folder: "garage" | "figur";
  ground: Still[];
  rooms: Still[];
  seats: Seat[];
  /** Je Trakt: Haltepunkte auf dem Gang und wie viele Leute unterwegs sind. */
  walks: { wing: number; stops: Point[]; walkers: { person: Person; look: number }[] }[];
  /** Schild am Empfang. */
  sign?: Point;
  bounds: { x0: number; y0: number; x1: number; y1: number };
}

export const wingStart = (wing: number): number => wing * (ROOM.depth + ROOM.yard);
/** Zweite Farbe der Kleidung, damit sich niemand doppelt: 0 wie gerendert. */
const LOOKS = 3;

export function sceneOf(h: Headquarters, assets: Assets): Scene {
  if (h.wings.length === 0) return garageScene(h, assets);
  const ground: Still[] = [], rooms: Still[] = [], seats: Seat[] = [], walks: Scene["walks"] = [];
  const still = (name: string, at: Point): Still | null => assets.rooms[name] ? { key: `raum/${name}`, at, box: assets.rooms[name].b } : null;
  const push = (list: Still[], s: Still | null) => { if (s) list.push(s); };
  const widest = Math.max(...h.wings.map(w => w.rooms.length)), seen = new Map<Person, number>();
  let sign: Point | undefined, cars = 0;

  // Wiese ringsum, vorn die Straße; hier und da steht ein Auto am Rand.
  for (let row = h.wings.length * 2; row >= -2; row--) for (let col = widest + 1; col >= -2; col--) {
    push(ground, still(row !== -1 ? "hof_wiese_a" : col % 4 === 3 ? "hof_strasse_b" : "hof_strasse_a", [col * ROOM.width, row * ROOM.yard - ROOM.yard]));
  }
  for (let wing = h.wings.length - 1; wing >= 0; wing--) {
    const y = wingStart(wing), { rooms: kinds, yard } = h.wings[wing];
    for (let col = kinds.length - 1; col >= 0; col--) {
      const images = YARD_IMAGE[yard[col]];
      push(ground, still(images[yard[col] === "parking" ? cars++ % images.length : 0], [col * ROOM.width, y - ROOM.yard]));
    }
    push(rooms, still("ende_a", [kinds.length * ROOM.width, y]));
    for (let col = kinds.length - 1; col >= 0; col--) {
      const plan = ROOMS[kinds[col]], name = plan.image(h), x = col * ROOM.width, base: Point = [x, y];
      push(rooms, still(name, base));
      for (const [part, box] of Object.entries(assets.rooms[name]?.v ?? {})) {
        const cover = plan.covers[part];
        if (cover) rooms.push({ key: `raum/${name}-${part}`, at: base, box, cover: { ...cover, base } });
      }
      if (kinds[col] === "reception") sign = [x + 2.9, y + ROOM.depth - 0.19, 1.72];
    }
  }
  // Von vorn gezählt, damit die Leute im Blick ihre eigene Kleidung tragen.
  const look = (person: Person): number => { const n = seen.get(person) ?? 0; seen.set(person, n + 1); return n % LOOKS; };
  h.wings.forEach(({ rooms: kinds }, wing) => {
    const y = wingStart(wing);
    kinds.forEach((kind, col) => ROOMS[kind].places.forEach((place, i) => {
      const person = [...place.who].sort((a, b) => (seen.get(a) ?? 0) - (seen.get(b) ?? 0))[0];
      const move = (p: Point): Point => [p[0] + col * ROOM.width, p[1] + y, p[2]];
      seats.push({ ...place, id: `${wing}-${col}-${i}`, wing, person, look: look(person), room: kind, at: move(place.at), guest: place.guest && move(place.guest) });
    }));
    const stops = kinds.flatMap((kind, col) => ROOMS[kind].stop ? [[ROOMS[kind].stop![0] + col * ROOM.width, y + AISLE] as Point] : []);
    const walkers: Person[] = wing === 0 ? (kinds.length > 4 ? ["c", "e"] : ["c"]) : kinds.includes("assembly") || kinds.includes("warehouse") ? ["i"] : ["f"];
    walks.push({ wing, stops, walkers: walkers.map(person => ({ person, look: look(person) })) });
  });
  return { ppm: assets.ppm.figur, folder: "figur", ground, rooms, seats, walks, sign, bounds: {
    x0: -1, y0: -ROOM.yard - 1.5, x1: widest * ROOM.width + 0.5, y1: wingStart(h.wings.length - 1) + ROOM.depth,
  } };
}

/** Garage und angebautes Büro: ein gemeinsames Bild, größer aufgelöst als die Räume. */
function garageScene(h: Headquarters, assets: Assets): Scene {
  const big = h.stage === "workshop", people = h.workforce;
  const seats: Seat[] = [{ id: "a", wing: 0, person: "a", look: 0, room: null, at: [0, 0], body: [-2.5, 1.85], who: ["a"], job: "bench", does: [["loet", 20, 40]] }];
  if (big) seats.push({ id: "b", wing: 0, person: "b", look: 0, room: null, at: [0, 0], body: [3.74, 1.75], who: ["b"], job: "code", does: [["tipp", 14, 30]], guest: [2.8, 2.05], facing: 50 });
  if (big && people > 3) seats.push({ id: "d", wing: 0, person: "d", look: 0, room: null, at: [0, 0], body: [1.75, 3.14], who: ["d"], job: "office", does: [["tipp180", 14, 30]], guest: [2.8, 2.55], facing: 270 });
  const covers: Record<string, Cover> = { tuer: { x: 0, all: true }, tischD: { y: 2.45 }, bank: { y: 1.3 } };
  return {
    ppm: assets.ppm.garage, folder: "garage", ground: [], seats,
    rooms: [
      { key: `garage/haus${big ? 2 : 1}`, at: [0, 0], box: assets.garage.b },
      ...(big ? Object.entries(assets.garage.v).map(([part, box]): Still => ({ key: `garage/haus2-${part}`, at: [0, 0], box, cover: { ...covers[part], base: [0, 0] } })) : []),
    ],
    walks: big && people > 2 ? [{ wing: 0, stops: [[-0.75, AISLE], [2.8, AISLE]], walkers: [{ person: "c", look: 0 }] }] : [],
    bounds: big ? { x0: -4.4, y0: -0.3, x1: 5, y1: 4.1 } : { x0: -4.4, y0: -0.3, x1: 0.3, y1: 4.1 },
  };
}

/** Steht die Person hinter diesem Möbelstück? */
export function isCovered(cover: Cover & { base: Point }, at: Point, seated: boolean): boolean {
  if (seated && !cover.all) return false;
  const x = at[0] - cover.base[0], y = at[1] - cover.base[1];
  if (y < -0.5 || y > ROOM.depth + 0.5) return false;
  return (cover.x === undefined || x > cover.x) && (cover.y === undefined || y > cover.y);
}
