import { useState } from 'react';
import { updateMeta } from '../../db/db';
import { seedDefaults } from '../../db/months';
import { monthIdOf, monthLabel, todayISO } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';
import { BackupFormatError, BackupVersionError, restoreBackup } from '../../io/backup';
import { importParsed, monthIdFromFilename, parseBudgetWorkbook } from '../../io/importWorkbook';
import { readAsArrayBuffer, readAsText } from '../../io/readFile';

const isStandalone = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;

export function FirstLaunch({ onImported }: { onImported?(monthId: MonthId): void }) {
  const [file, setFile] = useState<File | null>(null);
  const [monthId, setMonthId] = useState<MonthId>(() => monthIdOf(todayISO()));
  const [status, setStatus] = useState<{ ok: boolean; text: string; warnings?: string[] }>();
  const [busy, setBusy] = useState(false);

  async function runImport(f: File, target: MonthId) {
    setBusy(true);
    setStatus(undefined);
    try {
      const parsed = await parseBudgetWorkbook(await readAsArrayBuffer(f));
      const { expenseCount, warnings } = await importParsed(target, parsed, { replace: true });
      setStatus({ ok: true, text: `Imported ${expenseCount} expenses into ${monthLabel(target)}`, warnings });
      onImported?.(target);
    } catch {
      setStatus({ ok: false, text: "This file doesn't look like your budget workbook. It needs Budget and Expenses sheets." });
    } finally {
      setBusy(false);
    }
  }

  async function restore(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    setStatus(undefined);
    try {
      await restoreBackup(await readAsText(f));
      setStatus({ ok: true, text: 'Backup restored.' });
    } catch (e) {
      const known = e instanceof BackupFormatError || e instanceof BackupVersionError;
      setStatus({ ok: false, text: known ? (e as Error).message : "This isn't a valid backup file." });
    } finally {
      setBusy(false);
    }
  }

  function pick(f: File | undefined) {
    if (!f) return;
    const fromName = monthIdFromFilename(f.name);
    if (fromName) void runImport(f, fromName);
    else setFile(f);
  }

  return (
    <main className="welcome">
      <h1>My Budget</h1>
      <p>Bring in your budget workbook to start with your own categories, limits and expenses. Moving to a new phone? Restore your backup instead.</p>

      <label className="btn btn--primary btn--block file-btn">
        Import my Excel file
        <input type="file" accept=".xlsx" aria-label="Import my Excel file" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
      </label>

      {file && (
        <div className="form">
          <label>
            Which month is {file.name}?
            <input className="input" type="month" value={monthId} onChange={(e) => setMonthId(e.target.value)} />
          </label>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void runImport(file, monthId)}>Import</button>
        </div>
      )}

      {status && (
        <div role="status">
          <p className={status.ok ? 'pos' : 'neg'}>{status.text}</p>
          {status.warnings?.map((w) => <p key={w} className="muted notice">{w}</p>)}
        </div>
      )}

      <label className="btn btn--block file-btn">
        Restore from backup
        <input type="file" accept=".json,application/json" aria-label="Restore from backup" disabled={busy} onChange={(e) => void restore(e.target.files?.[0])} />
      </label>

      <button
        type="button"
        className="btn btn--block"
        disabled={busy}
        onClick={async () => {
          await seedDefaults(monthIdOf(todayISO()));
          await updateMeta({ onboarded: true });
        }}
      >
        Start with default categories
      </button>

      {!isStandalone() && (
        <p className="muted">For the best experience, tap Share → Add to Home Screen in Safari.</p>
      )}
    </main>
  );
}
