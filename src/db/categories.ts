import { nextMonthId } from '../domain/monthId';
import type { CategoryKind, MonthId } from '../domain/types';
import { db } from './db';
import { DuplicateNameError, InvalidAmountError } from './errors';
import { ensureMonth } from './months';

const norm = (s: string) => s.trim().toLowerCase();
const lineId = (monthId: MonthId, categoryId: string) => `${monthId}:${categoryId}`;
const tables = () => [db.categories, db.months, db.monthLines, db.expenses];

function checkLimit(limit: number) {
  if (!Number.isInteger(limit) || limit < 0) throw new InvalidAmountError('Limit must be a whole number, 0 or more');
}

async function namesInMonth(monthId: MonthId): Promise<Map<string, string>> {
  const lines = await db.monthLines.where('monthId').equals(monthId).toArray();
  const cats = await db.categories.bulkGet(lines.map((l) => l.categoryId));
  return new Map(cats.filter(Boolean).map((c) => [norm(c!.name), c!.id]));
}

export async function addCategory(monthId: MonthId, input: { name: string; kind: CategoryKind; limit: number }): Promise<string> {
  const name = input.name.trim();
  checkLimit(input.limit);
  await ensureMonth(monthId);
  return db.transaction('rw', tables(), async () => {
    if (!name || (await namesInMonth(monthId)).has(norm(name))) throw new DuplicateNameError(name);
    const id = crypto.randomUUID();
    await db.categories.add({ id, name, kind: input.kind });
    const months = (await db.months.toCollection().primaryKeys()).filter((m) => m >= monthId);
    for (const m of months) {
      const lines = await db.monthLines.where('monthId').equals(m).toArray();
      const kinds = await db.categories.bulkGet(lines.map((l) => l.categoryId));
      const sameKind = lines.filter((_, i) => kinds[i]?.kind === input.kind);
      const sortOrder = sameKind.length ? Math.max(...sameKind.map((l) => l.sortOrder)) + 1 : 0;
      await db.monthLines.add({ id: lineId(m, id), monthId: m, categoryId: id, limit: input.limit, sortOrder });
    }
    return id;
  });
}

export async function renameCategory(categoryId: string, name: string): Promise<void> {
  const clean = name.trim();
  await db.transaction('rw', db.categories, async () => {
    const clash = (await db.categories.toArray()).find(
      (c) => c.id !== categoryId && !c.archivedFrom && norm(c.name) === norm(clean),
    );
    if (!clean || clash) throw new DuplicateNameError(clean);
    await db.categories.update(categoryId, { name: clean });
  });
}

export async function setLimit(monthId: MonthId, categoryId: string, limit: number): Promise<void> {
  checkLimit(limit);
  await ensureMonth(monthId);
  await db.monthLines.update(lineId(monthId, categoryId), { limit });
}

export type DeleteOutcome = 'removed-now' | 'removed-from-next-month';

/** FR-8: never touches earlier months. */
export async function deleteCategory(monthId: MonthId, categoryId: string): Promise<DeleteOutcome> {
  await ensureMonth(monthId);
  return db.transaction('rw', tables(), async () => {
    const hasExpenses = async (m: MonthId) =>
      (await db.expenses.where('monthId').equals(m).filter((e) => e.categoryId === categoryId).count()) > 0;

    let outcome: DeleteOutcome;
    if (await hasExpenses(monthId)) {
      await db.categories.update(categoryId, { archivedFrom: nextMonthId(monthId) });
      outcome = 'removed-from-next-month';
    } else {
      await db.monthLines.delete(lineId(monthId, categoryId));
      await db.categories.update(categoryId, { archivedFrom: monthId });
      outcome = 'removed-now';
    }
    const later = (await db.months.toCollection().primaryKeys()).filter((m) => m > monthId);
    for (const m of later) {
      if (!(await hasExpenses(m))) await db.monthLines.delete(lineId(m, categoryId));
    }
    return outcome;
  });
}

export async function moveCategory(monthId: MonthId, categoryId: string, dir: 'up' | 'down'): Promise<void> {
  await ensureMonth(monthId);
  await db.transaction('rw', [db.monthLines, db.categories], async () => {
    const lines = await db.monthLines.where('monthId').equals(monthId).toArray();
    const cats = await db.categories.bulkGet(lines.map((l) => l.categoryId));
    const kind = cats.find((c) => c?.id === categoryId)?.kind;
    const same = lines.filter((_, i) => cats[i]?.kind === kind).sort((a, b) => a.sortOrder - b.sortOrder);
    const i = same.findIndex((l) => l.categoryId === categoryId);
    const j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= same.length) return;
    // Renumber so equal sortOrders can't make the swap a no-op.
    const order = same.map((l) => l.id);
    [order[i], order[j]] = [order[j], order[i]];
    await Promise.all(order.map((id, k) => db.monthLines.update(id, { sortOrder: k })));
  });
}
