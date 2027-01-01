import { describe, it, expect } from 'bun:test';
import { EconomyModel } from '@/components/EconomyModel';

describe('model without graphics chip', () => {
  it('is less popular with gamers', () => {
    const base = { cpu: 'MOS 6502', ram: '16KB RAM', sound: 'PC Speaker' };
    const g1 = EconomyModel.calculateSegmentAppeal({ ...base, gpu: 'MOS VIC' }, 'gamer', 1983, 1);
    const g0 = EconomyModel.calculateSegmentAppeal(base, 'gamer', 1983, 1);
    expect(g1 - g0).toBeGreaterThanOrEqual(20);
  });
});
