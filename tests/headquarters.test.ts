import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { castOf } from '@/components/headquarters/cast';
import { type Assets, bodyOf, isCovered, nearness, project, ROOMS, sceneOf } from '@/components/headquarters/plan';
import { headquartersOf, STAGES, workforceOf } from '@/lib/game/Headquarters';
import type { GameState } from '@/lib/game/NewGame';
import type { StaffMember } from '@/services/StaffService';

interface Firm { year?: number; team?: number; revenue?: number; lines?: number; stock?: number; mega?: string[] }
const firm = ({ year = 1985, team = 0, revenue = 0, lines = 0, stock = 0, mega = [] }: Firm = {}) => ({
  company: { name: 'Test', employees: team }, year, quarter: 1, staff: [], vcRounds: [],
  models: [{ stock }], unitHistory: [1000], revenueHistory: [1, 1, 1, 1].map(() => revenue / 4),
  capacity: { contract: 0, history: [], lines, building: [] },
  megaProjects: Object.fromEntries(mega.map(id => [id, { status: 'done', level: 1, quartersDone: 0 }])),
}) as unknown as GameState;

const assets = JSON.parse(readFileSync('public/hq/daten.json', 'utf8')) as Assets;
const roomsOf = (f: Firm) => headquartersOf(firm(f)).wings.flatMap(w => w.rooms);

test('Die Belegschaft passt zu echten Firmen der Zeit', () => {
  // Compaq 1983: 111 Mio. $ und 600 Leute; Apple 1986: 1,9 Mrd. $ und 5500; Dell 1990: 546 Mio. $ und 2100.
  for (const [year, revenue, people] of [[1983, 111e6, 600], [1986, 1.9e9, 5500], [1990, 546e6, 2100]] as const) {
    const ours = workforceOf(firm({ year, revenue }));
    expect(ours).toBeGreaterThan(people * 0.6);
    expect(ours).toBeLessThan(people * 1.7);
  }
});

test('Am Anfang arbeitet man allein in der Garage, das Team zählt immer mit', () => {
  expect(headquartersOf(firm())).toMatchObject({ stage: 'garage', workforce: 1, team: 0, wings: [] });
  expect(headquartersOf(firm({ team: 1 }))).toMatchObject({ stage: 'workshop', workforce: 2 });
  expect(headquartersOf(firm({ team: 9 }))).toMatchObject({ stage: 'suite', workforce: 10 });
});

test('Mit dem Umsatz wächst die Firma durch alle Größen und schrumpft auch wieder', () => {
  const stages = [0, 0.3e6, 3e6, 15e6, 40e6, 120e6].map((revenue, i) => headquartersOf(firm({ revenue, team: i ? 2 : 0 })).stage);
  expect(stages).toEqual(STAGES.map(([name]) => name));
  expect(headquartersOf(firm({ revenue: 3e6 })).stage).toBe('suite');
});

test('Räume zeigen nur, was die Firma hat', () => {
  expect(roomsOf({ revenue: 20e6 })).not.toContain('assembly');
  expect(roomsOf({ revenue: 20e6, lines: 1 })).toEqual(expect.arrayContaining(['assembly', 'testing', 'warehouse']));
  expect(roomsOf({ revenue: 120e6, lines: 3 }).filter(r => r === 'assembly')).toHaveLength(3);
  const plain = roomsOf({ revenue: 120e6 }), grand = roomsOf({ revenue: 120e6, year: 1990, mega: ['os', 'risc', 'fab', 'distribution'] });
  for (const room of ['software', 'chipLab', 'cleanRoom'] as const) { expect(plain).not.toContain(room); expect(grand).toContain(room); }
  expect(grand.filter(r => r === 'warehouse')).toHaveLength(2);
  expect([0, 200, 900].map(stock => headquartersOf(firm({ stock })).stock)).toEqual([0, 1, 2]);
});

const sizes: Firm[] = [{}, { team: 1 }, { team: 4 }, { revenue: 3e6 }, { revenue: 5e6, lines: 1 }, { revenue: 20e6, lines: 2 }, { revenue: 40e6, year: 1988, lines: 2, stock: 900, mega: ['os'] },
  { revenue: 150e6, year: 1992, lines: 4, stock: 100, mega: ['os', 'risc', 'fab', 'distribution'] }, { revenue: 150e6 }];

test('Zu jeder Größe gibt es alle Bilder und Bewegungen', () => {
  for (const size of sizes) {
    const house = headquartersOf(firm(size)), scene = sceneOf(house, assets);
    for (const s of [...scene.ground, ...scene.rooms]) expect(existsSync(`public/hq/${s.key}.webp`), s.key).toBe(true);
    for (const wing of house.wings) for (const room of wing.rooms) expect(assets.rooms[ROOMS[room].image(house)], room).toBeDefined();
    for (const seat of scene.seats) for (const [loop] of seat.does) expect(assets.seq[`${scene.folder}/${seat.person}_${loop}`], `${seat.person}_${loop}`).toBeDefined();
    for (const walk of scene.walks) for (const { person: p } of walk.walkers) for (const turn of [0, 1, 2, 3]) expect(assets.seq[`${scene.folder}/${p}_geh${turn}`], `${p}_geh${turn}`).toBeDefined();
  }
  for (const key of Object.keys(assets.seq)) expect(existsSync(`public/hq/${key}.webp`), key).toBe(true);
});

test('Jedes Möbelstück, das als eigenes Bild vorliegt, hat eine Regel', () => {
  for (const plan of Object.values(ROOMS)) for (const era of ['early', 'late'] as const) {
    const name = plan.image({ era, stock: 1 } as never);
    for (const part of Object.keys(assets.rooms[name]?.v ?? {})) expect(plan.covers[part], `${name}-${part}`).toBeDefined();
  }
});

test('Wer vorn steht, verdeckt; wer am Tisch sitzt, wird nur vom Rechner verdeckt', () => {
  expect(nearness([0, 0])).toBeGreaterThan(nearness([1, 0]));
  expect(nearness([0, 0])).toBeGreaterThan(nearness([0, 1]));
  expect(project([0, 0, 1])[1]).toBeLessThan(0);
  const seat = ROOMS.sales.places[0], base = { base: [0, 0] as [number, number] };
  expect(isCovered({ ...ROOMS.sales.covers.p1, ...base }, bodyOf(seat), true)).toBe(false);
  expect(isCovered({ ...ROOMS.sales.covers.r_p1, ...base }, bodyOf(seat), true)).toBe(true);
  expect(isCovered({ ...ROOMS.sales.covers.p1, ...base }, [1, 1.2], false)).toBe(false);
});

test('Eingestellte sitzen an passenden Plätzen, niemand doppelt', () => {
  const scene = sceneOf(headquartersOf(firm({ revenue: 20e6, lines: 1 })), assets), actors = scene.seats.map(s => ({ id: s.id, person: s.person, seat: s }));
  const staff = [['1', 'Mary Smith', 'support'], ['2', 'James Miller', 'marketer'], ['3', 'Linda Lee', 'engineer']].map(([id, name, role]) => ({ id, name, role }) as StaffMember);
  const cast = castOf(actors, staff), named = [...cast].filter(([, who]) => 'staff' in who);
  expect(named).toHaveLength(3);
  expect(new Set(named.map(([id]) => id)).size).toBe(3);
  expect([...cast.values()].filter(who => 'founder' in who)).toHaveLength(1);
});
