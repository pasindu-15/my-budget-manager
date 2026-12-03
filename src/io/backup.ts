import { db, getMeta } from '../db/db';
import { todayISO } from '../domain/monthId';
import type { Category, Expense, ItemRule, Meta, Month, MonthLine } from '../domain/types';

export interface BackupFile {
  app: 'my-budget-manager';
  /** 2 adds itemRules; version-1 files still restore. */
  schemaVersion: 1 | 2;
  exportedAt: string;
  categories: Category[];
  months: Month[];
  monthLines: MonthLine[];
  expenses: Expense[];
  itemRules?: ItemRule[];
}

export class BackupFormatError extends Error {
  constructor() { super("This isn't a valid backup file."); this.name = 'BackupFormatError'; }
}
export class BackupVersionError extends Error {
  constructor() { super('This backup is from a newer version of the app.'); this.name = 'BackupVersionError'; }
}

export async function createBackup(): Promise<BackupFile> {
  const [categories, months, monthLines, expenses, itemRules] = await Promise.all([
    db.categories.toArray(), db.months.toArray(), db.monthLines.toArray(), db.expenses.toArray(), db.itemRules.toArray(),
  ]);
  return { app: 'my-budget-manager', schemaVersion: 2, exportedAt: new Date().toISOString(), categories, months, monthLines, expenses, itemRules };
}

export function backupFileName(now: Date = new Date()): string {
  return `budget-backup-${todayISO(now)}.json`;
}

/** Validates first; only a valid file replaces the data. */
export async function restoreBackup(raw: string): Promise<void> {
  let data: Partial<BackupFile>;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new BackupFormatError();
  }
  if (!data || typeof data !== 'object' || data.app !== 'my-budget-manager') throw new BackupFormatError();
  if (data.schemaVersion !== 1 && data.schemaVersion !== 2) throw new BackupVersionError();
  const lists = [data.categories, data.months, data.monthLines, data.expenses];
  if (!lists.every(Array.isArray)) throw new BackupFormatError();
  const itemRules = Array.isArray(data.itemRules) ? data.itemRules : [];

  const meta = await getMeta();
  await db.transaction('rw', [db.categories, db.months, db.monthLines, db.expenses, db.meta, db.itemRules], async () => {
    await Promise.all([db.categories.clear(), db.months.clear(), db.monthLines.clear(), db.expenses.clear(), db.itemRules.clear()]);
    await db.categories.bulkAdd(data.categories!);
    await db.months.bulkAdd(data.months!);
    await db.monthLines.bulkAdd(data.monthLines!);
    await db.expenses.bulkAdd(data.expenses!);
    await db.itemRules.bulkAdd(itemRules);
    await db.meta.put({ ...meta, onboarded: true });
  });
}

const DAY = 86_400_000;

export function needsBackupReminder(meta: Meta, now: number): boolean {
  const stale = !meta.lastBackupAt || now - meta.lastBackupAt > 30 * DAY;
  const snoozed = !!meta.backupBannerDismissedAt && now - meta.backupBannerDismissedAt <= 7 * DAY;
  return stale && !snoozed;
}
