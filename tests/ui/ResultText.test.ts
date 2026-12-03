import { describe, expect, it } from 'vitest';
import { resultText } from '../../src/ui/components/ResultText';

describe('resultText', () => {
  it('reads "Balance: X" for a month that has not ended, keeping the sign', () => {
    expect(resultText('2099-01', 212400)).toBe('Balance: 212,400');
    expect(resultText('2099-01', -5000)).toBe('Balance: -5,000');
  });
  it('reads "Saved: X" or "Overspent: X" for an ended month', () => {
    expect(resultText('2020-01', 27318)).toBe('Saved: 27,318');
    expect(resultText('2020-01', -48300)).toBe('Overspent: 48,300');
  });
});
