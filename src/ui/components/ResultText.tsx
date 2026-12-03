import { resultLabel } from '../../domain/calc';
import { formatLKR } from '../../domain/format';
import { monthIdOf, todayISO } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';

/** "Balance: 212,400" while the month runs, then "Saved: 27,318" or "Overspent: 48,300". */
export function resultText(monthId: MonthId, result: number): string {
  const label = resultLabel(monthId, result, monthIdOf(todayISO()));
  return `${label}: ${formatLKR(label === 'Balance' ? result : Math.abs(result))}`;
}

export const signClass = (n: number) => (n < 0 ? 'neg' : 'pos');
