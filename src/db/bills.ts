import { monthIdOf } from '../domain/monthId';
import type { Expense } from '../domain/types';
import { db } from './db';
import { CategoryNotInMonthError, InvalidAmountError } from './errors';
import { ensureMonth, linesFor } from './months';

export interface BillToSave {
  date: string;
  billRef: string;
  groups: { categoryId: string; amount: number; note: string }[];
  /** Categories the owner chose by hand, to remember for next time (spec FR-41). */
  rules: { key: string; label: string; categoryId: string }[];
}

/** Saves one expense per category in one go and returns an Undo that removes them all. */
export async function saveBill(bill: BillToSave): Promise<() => Promise<void>> {
  const monthId = monthIdOf(bill.date);
  const inMonth = new Set((await linesFor(monthId)).map((l) => l.categoryId));
  for (const g of bill.groups) {
    if (!Number.isInteger(g.amount) || g.amount <= 0) throw new InvalidAmountError();
    if (!inMonth.has(g.categoryId)) {
      const cat = await db.categories.get(g.categoryId);
      throw new CategoryNotInMonthError(cat?.name ?? 'This category', monthId);
    }
  }
  await ensureMonth(monthId);

  const now = Date.now();
  const expenses: Expense[] = bill.groups.map((g) => ({
    id: crypto.randomUUID(), monthId, date: bill.date, categoryId: g.categoryId,
    amount: g.amount, note: g.note, billRef: bill.billRef, createdAt: now, updatedAt: now,
  }));
  await db.transaction('rw', db.expenses, db.itemRules, async () => {
    await db.expenses.bulkAdd(expenses);
    await db.itemRules.bulkPut(bill.rules.map((r) => ({ id: r.key, categoryId: r.categoryId, label: r.label, updatedAt: now })));
  });
  const ids = expenses.map((e) => e.id);
  return async () => { await db.expenses.bulkDelete(ids); };
}

/** An expense already saved from this bill, if any (spec FR-42). */
export function findBillImport(billRef: string): Promise<Expense | undefined> {
  return db.expenses.where('billRef').equals(billRef).first();
}

export async function getItemRules(): Promise<Map<string, string>> {
  return new Map((await db.itemRules.toArray()).map((r) => [r.id, r.categoryId]));
}

export function deleteItemRule(id: string): Promise<void> {
  return db.itemRules.delete(id);
}
