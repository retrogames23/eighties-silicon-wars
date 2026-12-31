import type { TFunction } from 'i18next';
import { GameMechanics } from '@/lib/game';

/** Beschreibung eines eigenen Chips in der Sprache des Spielers, auch für Chips aus alten Spielständen. */
export const chipText = (t: TFunction, chip: { type: string; year: number; performance: number; cost: number }): string => {
  const market = GameMechanics.getBestMarketHardware(chip.type, chip.year);
  const advantage = Math.round(((chip.performance / chip.cost) / (market.performance / market.cost) - 1) * 100);
  return t(`hardware:ownChip.${chip.type}`, { year: chip.year, advantage });
};
