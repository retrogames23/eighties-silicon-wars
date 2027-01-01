import type { TFunction } from 'i18next';
import { bestMarketHardware } from '@/lib/game/CustomChips';

/** Beschreibung eines eigenen Chips in der Sprache des Spielers, auch für Chips aus alten Spielständen. */
export const chipText = (t: TFunction, chip: { type: string; year: number; quarter?: number; performance: number; launchCost: number }): string => {
  const market = bestMarketHardware(chip.type, chip.year, chip.quarter ?? 4);
  const advantage = Math.max(0, Math.round(((chip.performance / chip.launchCost) / (market.performance / market.cost) - 1) * 100));
  return t(`hardware:ownChip.${chip.type}`, { year: chip.year, advantage });
};
