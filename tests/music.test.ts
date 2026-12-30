import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { OVERLAP_S, PLAYLIST, fadeCurve, phaseAt } from '../src/lib/musicPlayer';

describe('Musik', () => {
  test('beim Wechsel bleibt die Gesamtlautstärke gleich', () => {
    const out = fadeCurve(1, 0), into = fadeCurve(0, 1);
    out.forEach((v, i) => expect(v ** 2 + into[i] ** 2).toBeCloseTo(1, 5));
  });
  test('das nächste Stück setzt erst ganz am Ende ein', () => {
    expect(phaseAt(10, 77)).toBe('play');
    expect(phaseAt(60, 77)).toBe('preload');
    expect(phaseAt(77 - OVERLAP_S - 0.5, 77)).toBe('preload');
    expect(phaseAt(77 - OVERLAP_S, 77)).toBe('next');
    expect(phaseAt(0, NaN)).toBe('play');
  });
  test('alle mitgelieferten Stücke sind vorhanden', () => {
    PLAYLIST.filter(t => t.src.startsWith('/audio/')).forEach(t => expect(existsSync(`public${t.src}`)).toBe(true));
  });
});
