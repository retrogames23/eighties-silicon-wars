// ============================================================================
// Guide — das geführte erste Jahr. Jedes Quartal kommt etwas Neues dazu, und immer
// ist nur der nächste Schritt zu sehen. Ob ein Schritt erledigt ist, steht im
// Spielstand; was man sich nur ansehen soll, merkt sich `guideSeen`.
// ============================================================================

import { applicants, type Target } from "@/lib/game/Desk";
import { quarterIndex } from "@/lib/game/Difficulty";
import type { GameState } from "@/lib/game/NewGame";
import type { StaffRole } from "@/services/StaffService";

export type LessonId = "engineer" | "marketer" | "device" | "ads" | "price" | "reasons" | "support" | "christmas" | "value";

interface Lesson {
  id: LessonId;
  quarter: 1 | 2 | 3 | 4;
  target: (g: GameState) => Target;
  done: (g: GameState) => boolean;
  /** Ergibt der Schritt gerade keinen Sinn, fällt er weg. */
  applies: (g: GameState) => boolean;
}

export interface GuideStep {
  /** "finish": Alles erledigt, die Runde kann enden. */
  id: LessonId | "finish";
  quarter: number;
  target: Target | null;
  /** Erledigte und alle Schritte dieses Quartals, den Rundenwechsel mitgezählt. */
  done: number;
  total: number;
}

const has = (g: GameState, role: StaffRole) => g.staff.some(m => m.role === role);
const seen = (g: GameState, id: LessonId) => g.guideSeen?.includes(id) ?? false;
const onSale = (g: GameState) => g.models.find(m => m.status === "released");
const firstHire = (id: LessonId, quarter: Lesson["quarter"], role: StaffRole, area: Extract<Target, { kind: "area" }>["area"], when: (g: GameState) => boolean = () => true): Lesson =>
  ({ id, quarter, target: () => ({ kind: "area", area }), done: g => has(g, role), applies: g => when(g) && (has(g, role) || applicants(g).some(c => c.role === role)) });

const LESSONS: Lesson[] = [
  firstHire("engineer", 1, "engineer", "development"),
  firstHire("marketer", 1, "marketer", "marketing"),
  { id: "device", quarter: 1, target: () => ({ kind: "workshop" }), done: g => g.models.length > 0, applies: () => true },
  { id: "ads", quarter: 2, target: () => ({ kind: "area", area: "marketing" }), done: g => g.budget.marketing > 0, applies: g => has(g, "marketer") },
  { id: "price", quarter: 2, target: g => ({ kind: "device", id: onSale(g)!.id }), done: g => seen(g, "price"), applies: g => !!onSale(g) },
  { id: "reasons", quarter: 3, target: () => ({ kind: "sales" }), done: g => seen(g, "reasons"), applies: g => (g.salesAnalysis?.after ?? 0) > 0 },
  firstHire("support", 3, "support", "support", g => !!onSale(g)),
  { id: "christmas", quarter: 4, target: g => ({ kind: "device", id: onSale(g)!.id }), done: g => seen(g, "christmas"), applies: g => !!onSale(g) },
  { id: "value", quarter: 4, target: () => ({ kind: "value" }), done: g => seen(g, "value"), applies: () => true },
];

const quarterOfGame = (g: GameState) => quarterIndex(g.year, g.quarter) - quarterIndex(1983, 1) + 1;

/** Was in diesem Quartal dran ist: das Neue und was vom vorigen noch offen ist. */
const lessonsOf = (g: GameState): Lesson[] => {
  const now = quarterOfGame(g);
  return LESSONS.filter(l => (l.quarter === now || (l.quarter < now && !l.done(g))) && l.applies(g));
};

/** Der nächste Schritt, `null` nach dem ersten Jahr. */
export function guideStep(g: GameState): GuideStep | null {
  const quarter = quarterOfGame(g);
  if (quarter > 4) return null;
  const lessons = lessonsOf(g), open = lessons.find(l => !l.done(g));
  return {
    id: open?.id ?? "finish", quarter, target: open?.target(g) ?? null,
    done: lessons.filter(l => l.done(g)).length, total: lessons.length + 1,
  };
}

/** Wer das richtige Blatt öffnet, hat den Schritt erledigt, gleich auf welchem Weg. */
export function withSeen(g: GameState, target: Target): GameState {
  if (quarterOfGame(g) > 4) return g;
  const fresh = lessonsOf(g)
    .filter(l => !l.done(g) && l.target(g).kind === target.kind && target.kind !== "area" && target.kind !== "workshop").map(l => l.id);
  return fresh.length > 0 ? { ...g, guideSeen: [...(g.guideSeen ?? []), ...fresh] } : g;
}
