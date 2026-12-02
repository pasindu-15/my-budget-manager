import { buildMonthView, type MonthView } from '../domain/calc';
import type { Category, MonthId, MonthLine } from '../domain/types';
import { db } from './db';
import { DEFAULT_CATEGORIES } from './defaults';

const lineId = (monthId: MonthId, categoryId: string) => `${monthId}:${categoryId}`;

/** Creates a month by copying the nearest existing month (earlier first), or the defaults. */
export async function ensureMonth(monthId: MonthId): Promise<void> {
  await db.transaction('rw', [db.months, db.monthLines, db.categories], async () => {
    if (await db.months.get(monthId)) return;
    const ids = (await db.months.toCollection().primaryKeys()).sort();
    const earlier = ids.filter((id) => id < monthId);
    const source = earlier.length ? earlier[earlier.length - 1] : ids.find((id) => id > monthId);

    let lines: MonthLine[];
    if (source) {
      const categories = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
      const sourceLines = await db.monthLines.where('monthId').equals(source).toArray();
      lines = sourceLines
        .filter((l) => {
          const c = categories.get(l.categoryId);
          return c && (!c.archivedFrom || c.archivedFrom > monthId);
        })
        .map((l) => ({ ...l, id: lineId(monthId, l.categoryId), monthId }));
    } else {
      const categories: Category[] = DEFAULT_CATEGORIES.map((d) => ({ id: crypto.randomUUID(), name: d.name, kind: d.kind }));
      await db.categories.bulkAdd(categories);
      lines = categories.map((c, i) => ({
        id: lineId(monthId, c.id), monthId, categoryId: c.id, limit: DEFAULT_CATEGORIES[i].limit, sortOrder: i,
      }));
    }
    await db.months.add({ id: monthId, createdAt: Date.now() });
    await db.monthLines.bulkAdd(lines);
  });
}

export async function loadMonthView(monthId: MonthId): Promise<MonthView | undefined> {
  return db.transaction('r', [db.months, db.monthLines, db.categories, db.expenses], async () => {
    if (!(await db.months.get(monthId))) return undefined;
    const [lines, categories, expenses] = await Promise.all([
      db.monthLines.where('monthId').equals(monthId).toArray(),
      db.categories.toArray(),
      db.expenses.where('monthId').equals(monthId).toArray(),
    ]);
    return buildMonthView(monthId, lines, categories, expenses);
  });
}

export async function monthHasData(monthId: MonthId): Promise<boolean> {
  const [lines, expenses] = await Promise.all([
    db.monthLines.where('monthId').equals(monthId).count(),
    db.expenses.where('monthId').equals(monthId).count(),
  ]);
  return lines + expenses > 0;
}

/** First-launch "Start with default categories". */
export async function seedDefaults(monthId: MonthId): Promise<void> {
  await ensureMonth(monthId);
}
