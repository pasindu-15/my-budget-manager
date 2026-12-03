import { describe, expect, it } from 'vitest';
import { resultText } from '../../src/ui/components/ResultText';

describe('resultText', () => {
  it('reads "Balance: X" for a month that has not ended, keeping the sign', () => {
    expect(resultText('2099-01', 118600)).toBe('Balance: 118,600');
    expect(resultText('2099-01', -5000)).toBe('Balance: -5,000');
  });
  it('reads "Saved: X" or "Overspent: X" for an ended month', () => {
    expect(resultText('2020-01', 24525)).toBe('Saved: 24,525');
    expect(resultText('2020-01', -31800)).toBe('Overspent: 31,800');
  });
});
