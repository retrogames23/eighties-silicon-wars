import type { TFunction } from 'i18next';
import { HardwareManager } from '@/utils/HardwareManager';

/**
 * Anzeigename eines Bauteils. Der Name im Spielstand ist seine Kennung und
 * bleibt in jeder Sprache gleich; übersetzt wird nur die Anzeige.
 */
export const partName = (t: TFunction, name: string): string => {
  const key = HardwareManager.partKey(name);
  return key ? t(`hardware:names.${key}`, { defaultValue: name }) : name;
};
