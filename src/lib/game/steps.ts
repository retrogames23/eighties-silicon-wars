/** Schrittweite für „+“ und „−“: rund ein Zwanzigstel des Werts, auf eine glatte Zahl gerundet. */
export function niceStep(value: number, share = 0.05): number {
  const raw = Math.max(1, Math.abs(value) * share);
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map(n => n * power).reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
}

/** Nächste glatte Zahl in dieser Richtung, innerhalb der Grenzen. */
export function stepFrom(value: number, direction: 1 | -1, step: number, min = 0, max = Infinity): number {
  const next = direction > 0 ? (Math.floor(value / step + 1e-9) + 1) * step : (Math.ceil(value / step - 1e-9) - 1) * step;
  return Math.min(max, Math.max(min, next));
}
