// Was den Rundenknopf aufhält: nur, was die Firma in dieser Runde scheitern ließe.
// Alles andere steht längst auf dem Schreibtisch (Desk.ts). In den ersten vier Quartalen
// lässt sich die Runde ohne Team und Gerät nicht abschließen, danach wird nur gefragt.

import { quarterIndex } from "@/lib/game/Difficulty";

export interface ReadinessIssue {
  id: "noStaff" | "noModel" | "cashTight";
  severity: "blocker" | "warning";
  /** Bereich, in dem sich das beheben lässt. */
  tab: "management" | "development" | "financing";
}

export interface TurnReadinessInput {
  year: number;
  quarter: number;
  models: { status?: string }[];
  cash: number;
  /** Budgets und Gehälter dieses Quartals. */
  outflow: number;
  headcount: number;
}

const LEARNING_PHASE_QUARTERS = 4;

export function evaluateTurnReadiness({ year, quarter, models, cash, outflow, headcount }: TurnReadinessInput): ReadinessIssue[] {
  const severity = quarterIndex(year, quarter) - quarterIndex(1983, 1) < LEARNING_PHASE_QUARTERS ? "blocker" : "warning";
  const issues: ReadinessIssue[] = [];
  if (headcount <= 0) issues.push({ id: "noStaff", severity, tab: "management" });
  if (!models.some(m => m.status === "development" || m.status === "released")) issues.push({ id: "noModel", severity, tab: "development" });
  if (outflow > 0 && cash < outflow) issues.push({ id: "cashTight", severity: "warning", tab: "financing" });
  return issues;
}
