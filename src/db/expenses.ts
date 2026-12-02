import { monthIdOf } from '../domain/monthId';
import type { Expense } from '../domain/types';
import { db } from './db';
import { CategoryNotInMonthError, InvalidAmountError } from './errors';
import { ensureMonth, linesFor } from './months';

export interface ExpenseInput {
  date: string;
  categoryId: string;
  amount: number;
  amountExpr?: string;
  note?: string;
}

async function validate(input: ExpenseInput) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new InvalidAmountError();
  const monthId = monthIdOf(input.date);
  // Check before creating, so a blocked save leaves no empty month behind.
  if (!(await linesFor(monthId)).some((l) => l.categoryId === input.categoryId)) {
    const cat = await db.categories.get(input.categoryId);
    throw new CategoryNotInMonthError(cat?.name ?? 'This category', monthId);
  }
  await ensureMonth(monthId);
  return monthId;
}

const clean = (input: ExpenseInput) => ({
  date: input.date,
  categoryId: input.categoryId,
  amount: input.amount,
  amountExpr: input.amountExpr || undefined,
  note: input.note?.trim() || undefined,
});

export async function addExpense(input: ExpenseInput): Promise<string> {
  const monthId = await validate(input);
  const now = Date.now();
  const id = crypto.randomUUID();
  await db.expenses.add({ id, monthId, ...clean(input), createdAt: now, updatedAt: now });
  return id;
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<void> {
  const monthId = await validate(input);
  const existing = await db.expenses.get(id);
  if (!existing) return;
  await db.expenses.put({ ...existing, ...clean(input), monthId, updatedAt: Date.now() });
}

export async function deleteExpense(id: string): Promise<Expense> {
  const existing = await db.expenses.get(id);
  if (!existing) throw new Error('Expense not found');
  await db.expenses.delete(id);
  return existing;
}

export async function restoreExpense(e: Expense): Promise<void> {
  await db.expenses.put(e);
}

export async function categoryUsage(): Promise<Map<string, number>> {
  const usage = new Map<string, number>();
  await db.expenses.each((e) => usage.set(e.categoryId, (usage.get(e.categoryId) ?? 0) + 1));
  return usage;
}
