import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';

// Ohne Ebene im Verlauf verlässt die Zurück-Geste das Spiel, statt das Fenster zu schließen.
test('Jedes Fenster und jeder Bereich lässt sich mit „Zurück“ verlassen', () => {
  const layers = (file: string) => (readFileSync(`src/${file}`, 'utf8').match(/useBackLayer\(/g) ?? []).length;
  expect(layers('pages/Index.tsx')).toBe(6);
  expect(layers('components/frame/GameMenu.tsx')).toBe(2);
  expect(layers('components/GameDashboard.tsx')).toBe(1);
  expect(layers('components/IntroFooter.tsx')).toBe(2);
  expect(layers('components/report/QuarterReport.tsx')).toBe(3);
  expect(layers('components/ComputerDevelopment.tsx')).toBe(1);
});

test('Kein Text im Spiel ist kleiner als 13 Pixel', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.tsx'));
  for (const f of files) {
    const sizes = [...readFileSync(`src/${f}`, 'utf8').matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].map(m => Number(m[1]));
    expect({ f, small: sizes.filter(s => s < 13) }).toEqual({ f, small: [] });
  }
});
