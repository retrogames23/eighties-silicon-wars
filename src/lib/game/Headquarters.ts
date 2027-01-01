/**
 * Der Firmensitz: wie viele Leute hier arbeiten und in welchen Räumen.
 * Reine Anzeige, abgeleitet aus der Partie; nichts davon wirkt aufs Spiel zurück.
 *
 * Eingestellt werden im Spiel nur Schlüsselkräfte. Alle anderen stecken in den laufenden Kosten
 * (`ADMIN_SHARE`, Stückkosten, Unterhalt der Bänder). Ihre Zahl folgt dem Umsatz, geeicht an echten
 * Herstellern: Compaq 1983 rund 185 000 $ Umsatz je Kopf, Apple 1986 rund 345 000 $, Dell 1990 rund
 * 260 000 $. Quellen und Herleitung: docs/headquarters.md.
 */
import type { GameState } from "./NewGame";
import { capacityOf } from "./Capacity";
import { levelOf, projectFirm } from "./Projects";

/** Jahresumsatz je Kopf 1983 und sein jährlicher Anstieg. */
export const REVENUE_PER_HEAD = 200_000;
export const REVENUE_PER_HEAD_GROWTH = 0.03;
/** Löten, einsetzen, prüfen, verpacken: so viele Leute braucht ein eigenes Band. */
export const PEOPLE_PER_LINE = 15;

export type Stage = "garage" | "workshop" | "suite" | "building" | "headquarters" | "campus";
/** Ab so vielen Beschäftigten zieht die Firma um. */
export const STAGES: [Stage, number][] = [["garage", 0], ["workshop", 2], ["suite", 7], ["building", 30], ["headquarters", 120], ["campus", 300]];

export type RoomKind =
  | "reception" | "sales" | "support" | "boardroom" | "development" | "lab" | "office"
  | "software" | "chipLab" | "cleanRoom" | "assembly" | "testing" | "warehouse" | "canteen";
export type YardKind = "lawn" | "path" | "parking" | "loading";

export interface Wing {
  rooms: RoomKind[];
  /** Streifen vor dem Trakt, ein Feld je Raum. */
  yard: YardKind[];
}

export interface Headquarters {
  stage: Stage;
  /** Alle Beschäftigten, einschließlich Gründer:in und Team. */
  workforce: number;
  /** Eingestellte Schlüsselkräfte. */
  team: number;
  /** Ab 1987 stehen Rechner mit Maus und Fenstern auf den Tischen. */
  era: "early" | "late";
  /** Füllstand des Lagers: leer, halb, voll. */
  stock: 0 | 1 | 2;
  /** Trakte von vorn nach hinten; in der Garage leer. */
  wings: Wing[];
}

export function workforceOf(g: GameState): number {
  const team = Math.max(g.company.employees, g.staff?.length ?? 0) + 1;
  const perHead = REVENUE_PER_HEAD * Math.pow(1 + REVENUE_PER_HEAD_GROWTH, g.year - 1983);
  const byRevenue = projectFirm(g.revenueHistory, 0).yearRevenue / perHead;
  return Math.max(team, Math.round(byRevenue + capacityOf(g).lines * PEOPLE_PER_LINE));
}

export const stageOf = (workforce: number): Stage =>
  STAGES.reduce<Stage>((stage, [name, from]) => (workforce >= from ? name : stage), "garage");

/** Lager im Verhältnis zu dem, was die Firma im Quartal verkauft. */
function stockLevel(g: GameState): 0 | 1 | 2 {
  const units = g.models.reduce((sum, m) => sum + (m.stock ?? 0), 0);
  if (units <= 0) return 0;
  const sold = g.unitHistory?.at(-1) ?? 0;
  return units > sold * 0.3 ? 2 : 1;
}

const repeat = (kind: RoomKind, n: number): RoomKind[] => Array.from({ length: n }, () => kind);

function wingsOf(g: GameState, stage: Stage): Wing[] {
  if (stage === "garage" || stage === "workshop") return [];
  const lines = capacityOf(g).lines, has = (id: "distribution" | "os" | "fab" | "risc") => levelOf(g.megaProjects?.[id]) > 0;
  const special: RoomKind[] = [...(has("os") ? ["software" as const] : []), ...(has("risc") ? ["chipLab" as const] : []), ...(has("fab") ? ["cleanRoom" as const] : [])];
  const make = (most: number): RoomKind[] => lines > 0 ? [...repeat("assembly", Math.min(lines, most)), "testing"] : [];
  const store = repeat("warehouse", has("distribution") ? 2 : 1);

  const plan: RoomKind[][] = {
    suite: lines > 0
      ? [["reception", "sales", "development"], ["lab", ...make(1), "warehouse"]]
      : [["reception", "sales", "lab", "development"]],
    building: [["reception", "boardroom", "sales", "support", "development"], ["lab", ...special, ...make(1), ...store, "canteen"]],
    headquarters: [["reception", "boardroom", "sales", "support", "office", "development"], ["lab", ...special, ...make(special.length > 1 ? 1 : 2), ...store, "canteen"]],
    campus: [
      ["reception", "boardroom", "sales", "support", "office", "development"],
      ["lab", ...special, ...repeat("office", 4 - special.length), "canteen"],
      [...make(3), ...store, ...(lines > 0 ? [] : ["testing" as const, "office" as const])],
    ],
  }[stage] as RoomKind[][];

  return plan.map((rooms, i) => ({
    rooms,
    yard: rooms.map((room, x): YardKind =>
      room === "warehouse" ? "loading" : i === 0 && x === 0 ? "path" : (i === 0 ? x >= 2 && x < (stage === "suite" ? 3 : 5) : x === 1 || x === 2) ? "parking" : "lawn"),
  }));
}

export function headquartersOf(g: GameState): Headquarters {
  const workforce = workforceOf(g), stage = stageOf(workforce);
  return {
    stage, workforce, team: Math.max(g.company.employees, g.staff?.length ?? 0),
    era: g.year >= 1987 ? "late" : "early", stock: stockLevel(g), wings: wingsOf(g, stage),
  };
}
