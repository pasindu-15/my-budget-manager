import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetDb } from '../../src/db/db';
import { SummaryScreen } from '../../src/ui/screens/SummaryScreen';
import { seedOracle } from '../helpers/seed';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 2));
  await resetDb();
  await seedOracle('2026-11');
});
afterEach(() => vi.useRealTimers());

it('shows the month result and overspent categories in red', async () => {
  render(<SummaryScreen monthId="2026-11" onChangeMonth={() => {}} />);
  expect(await screen.findByText('Saved: 27,318')).toBeInTheDocument();
  const left = screen.getByTestId('left-Clothes');
  expect(left).toHaveTextContent('-28,570');
  expect(left).toHaveClass('neg');
  expect(screen.queryByText(/vs October/)).not.toBeInTheDocument();
});

it('compares with the previous month', async () => {
  await seedOracle('2026-10', { Clothes: 6570 });
  render(<SummaryScreen monthId="2026-11" onChangeMonth={() => {}} />);
  expect(await screen.findByText('vs October: ▲ 30,000 more spent')).toBeInTheDocument();
});
