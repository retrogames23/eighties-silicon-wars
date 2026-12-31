import { expect, test } from 'bun:test';
import { formatCurrency } from '../src/lib/formatters';

test('das Minus steht vor dem Dollarzeichen', () => {
  expect(formatCurrency(-300)).toBe('−$300');
  expect(formatCurrency(300)).toBe('$300');
  expect(formatCurrency(0)).toBe('$0');
});
