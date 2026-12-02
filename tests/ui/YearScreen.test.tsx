import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetDb } from '../../src/db/db';
import { YearScreen } from '../../src/ui/screens/YearScreen';
import { seedOracle } from '../helpers/seed';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 2));
  await resetDb();
  await seedOracle('2026-11');
});
afterEach(() => vi.useRealTimers());

it('lists the year with totals and opens a month', async () => {
  const onOpenMonth = vi.fn();
  render(<YearScreen year={2026} onChangeYear={() => {}} onOpenMonth={onOpenMonth} />);
  expect(await screen.findByText('Year total: Saved 27,318')).toBeInTheDocument();
  expect(screen.getAllByText('—')).toHaveLength(11);
  await userEvent.click(screen.getByRole('button', { name: /Nov/ }));
  expect(onOpenMonth).toHaveBeenCalledWith('2026-11');
});
