import { updateMeta } from '../db/db';
import { backupFileName, createBackup } from '../io/backup';
import { shareOrDownload } from '../io/share';

/** Shares a backup file and records the time unless the person cancelled. */
export async function backupNow(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const backup = await createBackup();
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const outcome = await shareOrDownload(blob, backupFileName());
  if (outcome !== 'cancelled') await updateMeta({ lastBackupAt: Date.now() });
  return outcome;
}
