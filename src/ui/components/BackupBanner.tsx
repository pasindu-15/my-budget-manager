import { useState } from 'react';
import { updateMeta } from '../../db/db';
import { useMeta } from '../../db/hooks';
import { needsBackupReminder } from '../../io/backup';
import { backupNow } from '../actions';

export function BackupBanner() {
  const meta = useMeta();
  const [busy, setBusy] = useState(false);
  if (!meta || !needsBackupReminder(meta, Date.now())) return null;
  return (
    <div className="banner" role="status">
      <p>It's been a while since your last backup.</p>
      <button type="button" className="link-btn" disabled={busy} onClick={async () => { setBusy(true); try { await backupNow(); } finally { setBusy(false); } }}>
        Back up now
      </button>
      <button type="button" className="link-btn" aria-label="Dismiss backup reminder" onClick={() => void updateMeta({ backupBannerDismissedAt: Date.now() })}>✕</button>
    </div>
  );
}
