import { expect, test } from 'bun:test';
import { evaluateTurnReadiness } from '@/lib/game/TurnReadiness';

const empty = { year: 1983, quarter: 1, models: [], cash: 500_000, outflow: 0, headcount: 0 };

test('Ohne Team und Gerät lässt sich im ersten Jahr keine Runde abschließen', () => {
  expect(evaluateTurnReadiness(empty)).toEqual([
    { id: 'noStaff', severity: 'blocker', target: { kind: 'area', area: 'development' } }, { id: 'noModel', severity: 'blocker', target: { kind: 'workshop' } },
  ]);
  expect(evaluateTurnReadiness({ ...empty, year: 1984 }).map(i => i.severity)).toEqual(['warning', 'warning']);
});

test('Sonst hält nur zu wenig Geld den Rundenknopf auf', () => {
  const firm = { ...empty, models: [{ status: 'released' }], headcount: 1, outflow: 80_000 };
  expect(evaluateTurnReadiness(firm)).toEqual([]);
  expect(evaluateTurnReadiness({ ...firm, cash: 50_000 })).toEqual([{ id: 'cashTight', severity: 'warning', target: { kind: 'tab', tab: 'financing' } }]);
});
