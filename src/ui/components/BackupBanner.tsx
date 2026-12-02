import { updateMeta } from '../../db/db';
import { useMeta } from '../../db/hooks';
import { needsBackupReminder } from '../../io/backup';

/** "Back up now" opens the Files and backup sheet, where the share happens from its own tap. */
export function BackupBanner({ onBackup }: { onBackup?(): void }) {
  const meta = useMeta();
  if (!meta || !needsBackupReminder(meta, Date.now())) return null;
  return (
    <div className="banner" role="status">
      <p>It's been a while since your last backup.</p>
      {onBackup && <button type="button" className="link-btn" onClick={onBackup}>Back up now</button>}
      <button type="button" className="link-btn" aria-label="Dismiss backup reminder" onClick={() => void updateMeta({ backupBannerDismissedAt: Date.now() })}>✕</button>
    </div>
  );
}
