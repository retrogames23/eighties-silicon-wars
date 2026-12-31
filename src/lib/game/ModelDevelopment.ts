// Entwicklung eines Modells: Dauer, Kosten, Fortschritt und Alterung.

/** Entwicklungskosten: Grundbetrag plus Aufwand je Komplexitätspunkt (1983er $). */
const DEVELOPMENT_COST_BASE = 50_000;
const DEVELOPMENT_COST_PER_COMPLEXITY = 2_500;

export function developmentTime(complexity: number): number {
  // Schnellere Entwicklung: 1-2 Quartale statt 1-3
  if (complexity <= 40) return 1; // Erhöht von 30 auf 40
  return 2; // Maximal 2 Quartale statt 3
}

/**
 * Einmalige Kosten eines neuen Modells (Konstruktion, Prototypen, Werkzeuge).
 * Unabhängig von den Stückkosten, die je verkauftem Gerät anfallen.
 */
export function developmentCost(complexity: number, year: number): number {
  const inflation = Math.pow(1.03, Math.max(0, year - 1983));
  const raw = (DEVELOPMENT_COST_BASE + complexity * DEVELOPMENT_COST_PER_COMPLEXITY) * inflation;
  return Math.round(raw / 1000) * 1000;
}

/**
 * Entwicklungsfortschritt eines Quartals. `developmentSpend` ist das
 * WIRKSAME Budget (siehe BudgetRules.effectiveSpend). Als Erscheinungstermin
 * gilt das Quartal der Fertigstellung — erst ab da altert das Modell.
 */
export function advanceDevelopment(models: any[], developmentSpend: number, year: number, quarter: number): any[] {
  const speed = Math.max(0.5, Math.min(2.0, developmentSpend / 30000)); // 30k = 1x
  return models.map(model => {
    if (model.status !== 'development') return model;
    const progress = Math.min(100, (model.developmentProgress ?? 0) + (100 / (model.developmentTime || 1)) * speed);
    return progress >= 100
      ? { ...model, status: 'released', developmentProgress: 100, releaseYear: year, releaseQuarter: quarter }
      : { ...model, developmentProgress: progress };
  });
}

/**
 * Berechnet Obsoleszenz-Info für Modelle
 */
export function obsolescence(
  releaseYear: number,
  releaseQuarter: number,
  currentYear: number,
  currentQuarter: number
): { factor: number; quarters: number } {
  const quartersSinceRelease = (currentYear - releaseYear) * 4 + (currentQuarter - releaseQuarter);
  const factor = Math.pow(0.9, Math.max(0, quartersSinceRelease));
  return { factor, quarters: quartersSinceRelease };
}
