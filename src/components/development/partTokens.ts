// Presentational token maps for the visual computer workbench.
// Colors are semantic CSS tokens defined in index.css (no hardcoded colors).
import type { HardwareComponent } from '@/utils/HardwareManager';

export type PartType = HardwareComponent['type'];
export type SlotType = PartType | 'case';

export const SLOT_ORDER: SlotType[] = ['cpu', 'gpu', 'memory', 'case', 'sound', 'storage', 'display'];

export const REQUIRED_SLOTS: SlotType[] = ['cpu', 'memory', 'case'];

export const slotColorVar: Record<SlotType, string> = {
  cpu: '--part-cpu',
  gpu: '--part-gpu',
  memory: '--part-memory',
  sound: '--part-sound',
  storage: '--part-storage',
  display: '--part-display',
  case: '--part-case',
};

export const slotColor = (slot: SlotType, alpha = 1) =>
  `hsl(var(${slotColorVar[slot]}) / ${alpha})`;

export interface WorkbenchCase {
  id: string;
  name: string;
  type: 'gamer' | 'office';
  quality: number;
  design: number;
  price: number;
  description: string;
  /** Era gating (presentation only) — chassis appear as the years progress. */
  availableFromYear?: number;
  availableFromQuarter?: number;
  available?: boolean;
}
