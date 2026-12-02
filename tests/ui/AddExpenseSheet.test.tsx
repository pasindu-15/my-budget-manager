import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, resetDb } from '../../src/db/db';
import { AddExpenseSheet } from '../../src/ui/screens/AddExpenseSheet';
import { catId, seedOracle } from '../helpers/seed';

const KEY: Record<string, string> = { '+': 'plus', '−': 'minus', '×': 'times' };
async function type(expr: string) {
  for (const ch of expr) await userEvent.click(screen.getByRole('button', { name: KEY[ch] ?? ch }));
}

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

describe('AddExpenseSheet', () => {
  it('saves an Excel-style sum with its expression', async () => {
    const onSaved = vi.fn();
    render(<AddExpenseSheet monthId="2026-11" categoryId={catId('Groceries')} onClose={() => {}} onSaved={onSaved} />);
    expect(await screen.findByRole('button', { name: 'Groceries', pressed: true })).toBeInTheDocument();
    await type('1600+300+230');
    expect(screen.getByText('= 2,130')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = await db.expenses.filter((e) => e.amount === 2130).first();
    expect(saved).toMatchObject({ amountExpr: '1600+300+230', date: '2026-11-01', categoryId: catId('Groceries') });
    expect(onSaved.mock.calls[0][1]).toBe('Saved 2,130 to Groceries');
  });

  it.each([
    ['1600++300', 'Incomplete'],
    ['1600+', 'Incomplete'],
    ['0', 'Must be more than 0'],
    ['5−10', 'Must be more than 0'],
  ])('disables Save for %s', async (expr, error) => {
    render(<AddExpenseSheet monthId="2026-11" categoryId={catId('Groceries')} onClose={() => {}} onSaved={() => {}} />);
    await screen.findByRole('button', { name: 'Groceries', pressed: true });
    await type(expr);
    expect(screen.getByText(error)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows the original expression when editing', async () => {
    const expense = (await db.expenses.toArray())[0];
    await db.expenses.update(expense.id, { amountExpr: '46*30', amount: 1380 });
    render(<AddExpenseSheet monthId="2026-11" expense={{ ...expense, amountExpr: '46*30', amount: 1380 }} onClose={() => {}} onSaved={() => {}} />);
    expect(await screen.findByText('46×30')).toBeInTheDocument();
    expect(screen.getByText('= 1,380')).toBeInTheDocument();
  });

  it('undoes a new expense', async () => {
    const before = await db.expenses.count();
    const onSaved = vi.fn();
    render(<AddExpenseSheet monthId="2026-11" categoryId={catId('Fruits')} onClose={() => {}} onSaved={onSaved} />);
    await screen.findByRole('button', { name: 'Fruits', pressed: true });
    await type('500');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await db.expenses.count()).toBe(before + 1);
    await onSaved.mock.calls[0][0]();
    expect(await db.expenses.count()).toBe(before);
  });

  it('keeps every digit when keys are tapped faster than the screen updates', async () => {
    render(<AddExpenseSheet monthId="2026-11" categoryId={catId('Groceries')} onClose={() => {}} onSaved={() => {}} />);
    await screen.findByRole('button', { name: 'Groceries', pressed: true });
    act(() => {
      for (const k of ['1', '2', 'plus', '3']) screen.getByRole('button', { name: k }).click();
    });
    expect(screen.getByText('12+3')).toBeInTheDocument();
    expect(screen.getByText('= 15')).toBeInTheDocument();
  });
});
