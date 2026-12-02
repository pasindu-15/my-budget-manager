import { buildMonthView, type MonthView } from '../domain/calc';
import type { Category, MonthId, MonthLine } from '../domain/types';
import { db } from './db';
import { DEFAULT_CATEGORIES } from './defaults';

const lineId = (monthId: MonthId, categoryId: string) => `${monthId}:${categoryId}`;

/**
 * The lines a month would start with if it were created now: copied from the nearest
 * existing month (earlier first), leaving out archived categories. Reads only.
 * Returns null when no month exists at all (first ever month uses the defaults).
 */
async function plannedLines(monthId: MonthId): Promise<MonthLine[] | null> {
  const ids = (await db.months.toCollection().primaryKeys()).sort();
  const earlier = ids.filter((id) => id < monthId);
  const source = earlier.length ? earlier[earlier.length - 1] : ids.find((id) => id > monthId);
  if (!source) return null;
  const categories = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
  const sourceLines = await db.monthLines.where('monthId').equals(source).toArray();
  return sourceLines
    .filter((l) => {
      const c = categories.get(l.categoryId);
      return c && (!c.archivedFrom || c.archivedFrom > monthId);
    })
    .map((l) => ({ ...l, id: lineId(monthId, l.categoryId), monthId }));
}

/** Saves a month. Called only before a write that needs it (spec FR-26: unvisited months stay "—"). */
export async function ensureMonth(monthId: MonthId): Promise<void> {
  await db.transaction('rw', [db.months, db.monthLines, db.categories], async () => {
    if (await db.months.get(monthId)) return;
    let lines = await plannedLines(monthId);
    if (!lines) {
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

/** The lines a month has, or would have if created now — without creating it. */
export async function linesFor(monthId: MonthId): Promise<MonthLine[]> {
  if (await db.months.get(monthId)) return db.monthLines.where('monthId').equals(monthId).toArray();
  return (await plannedLines(monthId)) ?? [];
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

/** The saved month's view, or a read-only preview of how it would start. */
export async function previewMonthView(monthId: MonthId): Promise<MonthView | undefined> {
  return db.transaction('r', [db.months, db.monthLines, db.categories, db.expenses], async () => {
    const saved = await loadMonthView(monthId);
    if (saved) return saved;
    const lines = await plannedLines(monthId);
    if (!lines) return undefined;
    return buildMonthView(monthId, lines, await db.categories.toArray(), []);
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
