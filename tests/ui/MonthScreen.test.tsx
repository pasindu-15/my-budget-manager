import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resetDb } from '../../src/db/db';
import { MonthScreen } from '../../src/ui/screens/MonthScreen';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

it('shows budget left and opens Add with the tapped category', async () => {
  const onAdd = vi.fn();
  render(<MonthScreen monthId="2026-11" onAdd={onAdd} onShowExpenses={() => {}} />);
  expect(await screen.findByText('27,318')).toBeInTheDocument();
  expect(screen.getByText('Budget left')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Groceries/ }));
  expect(onAdd).toHaveBeenCalledWith(catId('Groceries'));
});

it('shows fixed commitments as a collapsed total', async () => {
  render(<MonthScreen monthId="2026-11" onAdd={() => {}} onShowExpenses={() => {}} />);
  expect(await screen.findByText('405,000')).toBeInTheDocument();
  expect(screen.queryByText('Housing Loan')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Fixed commitments/ }));
  expect(screen.getByText('Housing Loan')).toBeInTheDocument();
});
