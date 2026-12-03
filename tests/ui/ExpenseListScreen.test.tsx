import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { resetDb } from '../../src/db/db';
import { ExpenseListScreen } from '../../src/ui/screens/ExpenseListScreen';
import { seedOracle } from '../helpers/seed';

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
