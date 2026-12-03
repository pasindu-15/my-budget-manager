import { expect, it } from 'vitest';
import { formatLKR } from '../../src/domain/format';

it('formats rupees with thousand separators', () => {
  expect(formatLKR(504000)).toBe('504,000');
  expect(formatLKR(-13450)).toBe('-13,450');
  expect(formatLKR(0)).toBe('0');
});
