import { resultLabel } from '../../domain/calc';
import { formatLKR } from '../../domain/format';
import { monthIdOf, todayISO } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';

/** "Saved 27,318", "Overspent 48,300" or "Left so far 212,400", coloured by sign. */
export function resultText(monthId: MonthId, result: number): string {
  const label = resultLabel(monthId, result, monthIdOf(todayISO()));
  return `${label} ${formatLKR(label === 'Left so far' ? result : Math.abs(result))}`;
}

export const signClass = (n: number) => (n < 0 ? 'neg' : 'pos');
