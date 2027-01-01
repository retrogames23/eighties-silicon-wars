import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { evaluateTurnReadiness } from '@/lib/game/TurnReadiness';

// Der Knopf am Hinweis muss dorthin führen, wo man das Fehlende einstellen kann.
test('Fehlende Budgets führen zu den Budgets, fehlende Leute zum Team', () => {
  const { blockers, warnings } = evaluateTurnReadiness({
    year: 1983, quarter: 1, cash: 500_000, headcount: 0, supportCoverage: 0.2,
    budget: { marketing: 0, development: 0, research: 0, support: 0 } as never,
    byRole: { developer: 0, marketing: 0, researcher: 0, support: 0 } as never,
    models: [{ status: 'released' }, { status: 'development' }],
  });
  const tab = Object.fromEntries([...blockers, ...warnings].map(i => [i.id, i.tab]));
  expect(tab).toMatchObject({
    noStaff: 'management', noMarketingBudget: 'budgets', noDevelopmentBudget: 'budgets', lowSupportCoverage: 'budgets',
  });
  expect(readFileSync('src/components/GameDashboard.tsx', 'utf8')).toContain('id="budgets"');
});
