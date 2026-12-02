import { useState } from 'react';
import { updateMeta } from '../../db/db';
import { seedDefaults } from '../../db/months';
import { monthIdOf, monthLabel, todayISO } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';
import { importParsed, monthIdFromFilename, parseBudgetWorkbook } from '../../io/importWorkbook';
import { readAsArrayBuffer } from '../../io/readFile';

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

  function pick(f: File | undefined) {
    if (!f) return;
    const fromName = monthIdFromFilename(f.name);
    if (fromName) void runImport(f, fromName);
    else setFile(f);
  }

  return (
    <main className="welcome">
      <h1>My Budget</h1>
      <p>Bring in your budget workbook to start with your own categories, limits and expenses.</p>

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
