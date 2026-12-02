import { expect, it } from 'vitest';
import { formatLKR } from '../../src/domain/format';

it('formats rupees with thousand separators', () => {
  expect(formatLKR(766000)).toBe('766,000');
  expect(formatLKR(-28570)).toBe('-28,570');
  expect(formatLKR(0)).toBe('0');
});
