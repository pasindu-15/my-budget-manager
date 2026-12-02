import { updateMeta } from '../db/db';
import { backupFileName, createBackup } from '../io/backup';

export interface PreparedFile {
  kind: 'export' | 'backup';
  blob: Blob;
  filename: string;
}

export async function prepareBackup(): Promise<PreparedFile> {
  const backup = await createBackup();
  return { kind: 'backup', blob: new Blob([JSON.stringify(backup)], { type: 'application/json' }), filename: backupFileName() };
}

export async function recordBackup(): Promise<void> {
  await updateMeta({ lastBackupAt: Date.now() });
}
