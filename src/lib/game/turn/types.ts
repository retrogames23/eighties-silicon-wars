import type { Setup } from "./prepare";
import type { Sales } from "./sell";
import type { Plan } from "./plan";
import type { Accounts } from "./settle";
import type { Standing } from "./standing";
import type { Solvency } from "./solvency";

/** Spielstand, auch aus alten Spielständen mit fehlenden Feldern. */
export type TurnState = any;

export const SEGMENTS = ["gamer", "business", "workstation"] as const;

/** Ergebnisse der ersten sechs Schritte. */
export interface Turn {
  setup: Setup;
  sales: Sales;
  plan: Plan;
  accounts: Accounts;
  standing: Standing;
  solvency: Solvency;
}
