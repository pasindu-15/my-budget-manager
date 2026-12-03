import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetDb } from '../../src/db/db';
import { loadMonthView } from '../../src/db/months';
import { BackupFormatError, BackupVersionError, backupFileName, createBackup, needsBackupReminder, restoreBackup } from '../../src/io/backup';
import type { Meta } from '../../src/domain/types';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

describe('backup and restore', () => {
  it('round-trips all data', async () => {
    const backup = await createBackup();
    await resetDb();
    await restoreBackup(JSON.stringify(backup));
    expect((await loadMonthView('2026-11'))!.result).toBe(24525);
    expect((await db.meta.get('meta'))!.onboarded).toBe(true);
  });
  it('rejects a non-backup file and keeps existing data', async () => {
    await expect(restoreBackup('PK\u0003\u0004 not json')).rejects.toBeInstanceOf(BackupFormatError);
    await expect(restoreBackup(JSON.stringify({ hello: 1 }))).rejects.toBeInstanceOf(BackupFormatError);
    expect((await loadMonthView('2026-11'))!.result).toBe(24525);
  });
  it('rejects a backup from a newer version and keeps existing data', async () => {
    const backup = await createBackup();
    await expect(restoreBackup(JSON.stringify({ ...backup, schemaVersion: 3 }))).rejects.toBeInstanceOf(BackupVersionError);
    expect((await loadMonthView('2026-11'))!.result).toBe(24525);
  });
  it('includes learned bill item rules (schema version 2)', async () => {
    await db.itemRules.put({ id: 'code:912005', categoryId: catId('Vegetables'), label: 'COCONUT', updatedAt: 1 });
    const backup = await createBackup();
    expect(backup.schemaVersion).toBe(2);
    await resetDb();
    await restoreBackup(JSON.stringify(backup));
    expect(await db.itemRules.get('code:912005')).toMatchObject({ categoryId: catId('Vegetables') });
  });
  it('still restores a version-1 backup, which has no rules', async () => {
    await db.itemRules.put({ id: 'name:x', categoryId: catId('Fruits'), label: 'X', updatedAt: 1 });
    const { itemRules: _rules, ...v1 } = { ...(await createBackup()), schemaVersion: 1 };
    await restoreBackup(JSON.stringify(v1));
    expect((await loadMonthView('2026-11'))!.result).toBe(24525);
    expect(await db.itemRules.count()).toBe(0);
  });
  it('names the file by date', () => {
    expect(backupFileName(new Date(2026, 11, 2))).toBe('budget-backup-2026-12-02.json');
  });
});

describe('needsBackupReminder', () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 11, 2);
  const meta = (m: Partial<Meta>): Meta => ({ key: 'meta', schemaVersion: 1, onboarded: true, ...m });
  it('reminds when never backed up', () => expect(needsBackupReminder(meta({}), now)).toBe(true));
  it('stays quiet after a recent backup', () => expect(needsBackupReminder(meta({ lastBackupAt: now - 10 * DAY }), now)).toBe(false));
  it('reminds after 30 days', () => expect(needsBackupReminder(meta({ lastBackupAt: now - 31 * DAY }), now)).toBe(true));
  it('snoozes for 7 days after dismissal', () =>
    expect(needsBackupReminder(meta({ lastBackupAt: now - 31 * DAY, backupBannerDismissedAt: now - 2 * DAY }), now)).toBe(false));
});
