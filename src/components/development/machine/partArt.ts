// Painted pictures of the parts; storage depends on the medium.
import type { HardwareComponent } from '@/utils/HardwareManager';
import type { SlotType } from '../partTokens';
import cpu from '@/assets/workbench/part-cpu.webp';
import memory from '@/assets/workbench/part-memory.webp';
import gpu from '@/assets/workbench/part-gpu.webp';
import sound from '@/assets/workbench/part-sound.webp';
import cassette from '@/assets/workbench/part-cassette.webp';
import floppy from '@/assets/workbench/part-floppy.webp';
import disk from '@/assets/workbench/part-disk.webp';
import optical from '@/assets/workbench/part-optical.webp';

export type BaySlot = Exclude<SlotType, 'case' | 'display'>;

export const BAY_SLOTS: BaySlot[] = ['cpu', 'memory', 'gpu', 'sound', 'storage'];

const PICTURES: Record<Exclude<BaySlot, 'storage'>, string> = { cpu, memory, gpu, sound };

const storageArt = (component?: HardwareComponent): string => {
  const id = `${component?.id ?? ''} ${component?.name ?? ''}`.toLowerCase();
  if (id.includes('cassette') || id.includes('kassette')) return cassette;
  if (id.includes('cd')) return optical;
  if (id.includes('floppy') || id.includes('disket')) return floppy;
  return component ? disk : floppy;
};

export const partArt = (slot: BaySlot, component?: HardwareComponent): string =>
  slot === 'storage' ? storageArt(component) : PICTURES[slot];
