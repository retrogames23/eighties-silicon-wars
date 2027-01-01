import { beforeEach, expect, test } from 'bun:test';
import { createNewGame } from '@/lib/game/NewGame';
import { clearLocalGame, readLocalGame, touchLocalGame, writeLocalGame } from '@/services/LocalGame';

const store = new Map<string, string>();
let full = false;
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { if (full) throw new Error('QuotaExceededError'); store.set(key, value); },
    removeItem: (key: string) => store.delete(key),
  },
});

beforeEach(() => { store.clear(); full = false; });

const game = createNewGame('normal', { name: 'Testwerke', logo: 'cpu' });

test('Eine als Gast begonnene Partie überlebt Neuladen und Anmelden unverändert', () => {
  expect(writeLocalGame(game, null)).toBe(true);
  const plain = JSON.parse(JSON.stringify(game));
  expect(readLocalGame(null)?.state).toEqual(plain);
  expect(readLocalGame('anna')?.state).toEqual(plain);
});

test('Die Partie eines Kontos sieht weder ein anderes Konto noch ein Gast', () => {
  writeLocalGame(game, 'anna');
  expect(readLocalGame('anna')).not.toBeNull();
  expect(readLocalGame('ben')).toBeNull();
  expect(readLocalGame(null)).toBeNull();
});

test('Nach dem Speichern im Konto gilt der Stand im Browser nicht als älter', () => {
  writeLocalGame(game, 'anna');
  const key = [...store.keys()][0];
  store.set(key, JSON.stringify({ ...JSON.parse(store.get(key)!), savedAt: 1 }));
  const before = Date.now();
  touchLocalGame();
  expect(readLocalGame('anna')!.savedAt).toBeGreaterThanOrEqual(before);
});

test('Beschädigtes, Leeres und ein voller Speicher stören das Spiel nicht', () => {
  expect(readLocalGame(null)).toBeNull();
  touchLocalGame();
  expect(store.size).toBe(0);
  for (const broken of ['{', '[]', '{"state":{}}', '7']) {
    store.set('computer-tycoon.game', broken);
    expect(readLocalGame(null)).toBeNull();
  }
  clearLocalGame();
  expect(store.size).toBe(0);
  full = true;
  expect(writeLocalGame(game, null)).toBe(false);
});
