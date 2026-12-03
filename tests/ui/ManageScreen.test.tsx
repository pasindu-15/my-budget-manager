import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { db, resetDb } from '../../src/db/db';
import { ManageScreen } from '../../src/ui/screens/ManageScreen';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

const renderManage = () => render(<ManageScreen monthId="2026-11" onChangeMonth={() => {}} />);

it('shows the budget totals', async () => {
  renderManage();
  expect(await screen.findByText('Day-to-day 244,000 · Fixed 260,000 · Total 504,000')).toBeInTheDocument();
});

it('adds a category and rejects a duplicate', async () => {
  renderManage();
  await userEvent.click(await screen.findByRole('button', { name: 'Add day-to-day category' }));
  await userEvent.type(screen.getByLabelText('Name'), 'Medical');
  await userEvent.type(screen.getByLabelText('Limit'), '5000');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/Total 509,000/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Add day-to-day category' }));
  await userEvent.type(screen.getByLabelText('Name'), 'groceries');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('A category with this name already exists.')).toBeInTheDocument();
});

it('deletes a commitment with an explanation', async () => {
  renderManage();
  await userEvent.click(await screen.findByRole('button', { name: /Lease/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText('Remove "Lease" from November 2026 onwards? Past months keep it.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
  expect(await screen.findByText(/Total 444,000/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Lease/ })).not.toBeInTheDocument();
});

it('renames a category', async () => {
  renderManage();
  await userEvent.click(await screen.findByRole('button', { name: /Amma/ }));
  const name = screen.getByLabelText('Name');
  await userEvent.clear(name);
  await userEvent.type(name, 'Mother');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('button', { name: /Mother/ })).toBeInTheDocument();
});

it('lists learned bill item rules and can forget one', async () => {
  await db.itemRules.put({ id: 'code:912005', categoryId: catId('Vegetables'), label: 'COCONUT', updatedAt: 1 });
  renderManage();
  expect(await screen.findByText('COCONUT')).toBeInTheDocument();
  expect(screen.getByText('→ Vegetables')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Forget COCONUT' }));
  await vi.waitFor(async () => expect(await db.itemRules.count()).toBe(0));
});
