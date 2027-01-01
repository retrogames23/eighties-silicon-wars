import { expect, test } from 'bun:test';
import { formatCompactCurrency, formatCurrency, formatPercent } from '../src/lib/formatters';

// Intl trennt Zahl und Zeichen mit einem festen Leerzeichen.
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

test('Beträge folgen der Sprache und kommen ohne Cent aus', () => {
  expect(plain(formatCurrency(394800, 'de'))).toBe('394.800 $');
  expect(formatCurrency(394800, 'en')).toBe('$394,800');
  expect(plain(formatCurrency(-300.4, 'de'))).toBe('−300 $');
  expect(formatCurrency(-300, 'en')).toBe('−$300');
  expect(formatCurrency(-0.2, 'en')).toBe('$0');
  expect(plain(formatCompactCurrency(-3771, 'de'))).toBe('−3.771 $');
  expect(formatCompactCurrency(409_053, 'en')).toBe('$409,053');
  expect(plain(formatCompactCurrency(90_400_000, 'de'))).toBe('90,4 Mio. $');
});

test('Anteile folgen der Sprache und haben höchstens eine Nachkommastelle', () => {
  expect(plain(formatPercent(270.66, 'de'))).toBe('270,7 %');
  expect(formatPercent(100, 'en')).toBe('100%');
});
