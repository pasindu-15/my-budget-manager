import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { resetDb } from '../../src/db/db';
import { ExpenseListScreen } from '../../src/ui/screens/ExpenseListScreen';
import { addExpense } from '../../src/db/expenses';
import { formatExpression } from '../../src/ui/screens/ExpenseListScreen';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

it('groups by day, filters by category, deletes and undoes', async () => {
  render(<ExpenseListScreen monthId="2026-11" onBack={() => {}} onEdit={() => {}} />);
  expect(await screen.findByText('Sun 1 Nov')).toBeInTheDocument();

  await screen.findByRole('option', { name: 'Clothes' });
  await userEvent.selectOptions(screen.getByLabelText('Category'), 'Clothes');
  expect(screen.getAllByTestId('expense-row')).toHaveLength(1);
  expect(screen.getByTestId('day-total')).toHaveTextContent('21,450');

  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText('No expenses')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByTestId('expense-row')).toBeInTheDocument();
});

it('formats a sum readably, with spaced operators that can wrap', () => {
  expect(formatExpression('2500+7000*2-480')).toBe('2,500\u00a0+ 7,000\u00a0× 2\u00a0− 480');
  expect(formatExpression('=1500-240')).toBe('1,500\u00a0− 240');
});

it('puts the breakdown on its own line under the category, not beside the amount', async () => {
  await addExpense({ date: '2026-11-02', categoryId: catId('Groceries'), amount: 23930, amountExpr: '2500+7000+3600+1500+2000+5000+1250+480+600', note: 'Weekly shop' });
  render(<ExpenseListScreen monthId="2026-11" onBack={() => {}} onEdit={() => {}} />);
  const breakdown = await screen.findByText(/^2,500\s\+ 7,000/);
  expect(breakdown.closest('.expense__main')).not.toBeNull();
  const amount = within(breakdown.closest('li')!).getByText('23,930');
  expect(amount.closest('.expense__main')).toBeNull();
});
