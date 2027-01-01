// Historische Verschiebungen der 80er-Jahre. Fest an (Jahr, Quartal) gebunden, kein Zufall:
// Preistoleranz, Käuferzahl und neue Erwartungen an die Technik.

export type Segment = 'gamer' | 'business' | 'workstation';

const at = (year: number, quarter: number) => year * 4 + quarter;

/** Preisschlacht der Heimcomputer (Atari, Commodore): mehr Käufer, aber sie zahlen weniger. */
const homeComputerCrash = (year: number, quarter: number): boolean =>
  at(year, quarter) >= at(1983, 3) && at(year, quarter) <= at(1984, 4);

/**
 * PC-Nachbauten (0..1): Sie erobern die Büros von 1985 bis Ende 1986 Schritt für Schritt
 * und bleiben. Der Preisdruck im Büro ist danach dauerhaft höher, dafür kaufen mehr Firmen.
 */
const clones = (year: number, quarter: number): number =>
  Math.max(0, Math.min(1, (at(year, quarter) - at(1984, 4)) / 8));

/** Wie viel die Zielgruppe gegenüber dem üblichen Höchstpreis zahlt. */
export function getParadigmMaxPriceMultiplier(segment: Segment, year: number, quarter: number): number {
  if (segment === 'gamer') return homeComputerCrash(year, quarter) ? 0.7 : 1;
  return segment === 'business' ? 1 - 0.15 * clones(year, quarter) : 1;
}

/** Wie viele Käufer es gegenüber dem üblichen Wachstum gibt. */
export function getParadigmSegmentSizeMultiplier(segment: Segment, year: number, quarter: number): number {
  if (segment === 'gamer') return homeComputerCrash(year, quarter) ? 1.15 : 1;
  return segment === 'business' ? 1 + 0.1 * clones(year, quarter) : 1;
}

/** Ab diesem Jahr erwarten Büros und Profis, dass grafische Oberflächen laufen. */
export const GUI_YEAR = 1989;
/** Abzug, wenn sie es nicht tun. */
export const GUI_PENALTY = 15;
/** Leistung, die eine grafische Oberfläche braucht: 512 KB Speicher und EGA-Grafik. */
const GUI_NEEDS = { ram: 70, gpu: 45 };

/** Punkte, die ein Gerät verliert, weil eine grafische Oberfläche darauf nicht läuft. */
export const guiDeduction = (segment: Segment, year: number, ramPerf: number, gpuPerf: number): number =>
  segment !== 'gamer' && year >= GUI_YEAR && (ramPerf < GUI_NEEDS.ram || gpuPerf < GUI_NEEDS.gpu) ? GUI_PENALTY : 0;
