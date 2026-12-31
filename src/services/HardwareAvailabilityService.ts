// Centralized Hardware Availability Service - Single Source of Truth
import { HardwareManager, type HardwareComponent } from '@/utils/HardwareManager';
import { type CustomChip } from '@/lib/game/types';

export class HardwareAvailabilityService {
  /**
   * Single source of truth for hardware availability
   * All UI components should use this method
   */
  static getAvailableHardware(
    currentYear: number,
    currentQuarter: number,
    customChips: CustomChip[] = []
  ): HardwareComponent[] {
    return HardwareManager.getAvailableComponents(currentYear, currentQuarter, customChips)
      .filter(component => component.available);
  }

  /**
   * Check if specific hardware is available at given time
   */
  static isHardwareAvailable(
    hardwareName: string,
    currentYear: number,
    currentQuarter: number,
    customChips: CustomChip[] = []
  ): boolean {
    const availableHardware = this.getAvailableHardware(currentYear, currentQuarter, customChips);
    return availableHardware.some(hw => hw.name === hardwareName);
  }
}