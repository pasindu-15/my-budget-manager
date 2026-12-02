import { db } from '../../src/db/db';
import type { MonthId } from '../../src/domain/types';
import { oracleMonth } from './oracle';

/** Write the November oracle month straight into the database. */
export async function seedOracle(monthId: MonthId = '2026-11', override: Record<string, number> = {}) {
  const { categories, lines, expenses } = oracleMonth(monthId, override);
  await db.transaction('rw', db.categories, db.months, db.monthLines, db.expenses, async () => {
    await db.categories.bulkPut(categories);
    await db.months.put({ id: monthId, createdAt: Date.now() });
    await db.monthLines.bulkPut(lines);
    await db.expenses.bulkPut(expenses);
  });
}

export const catId = (name: string) => `c-${name}`;
