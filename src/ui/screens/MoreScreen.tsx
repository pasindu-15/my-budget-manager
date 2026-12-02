import { useState } from 'react';
import { monthHasData } from '../../db/months';
import { monthLabel } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';
import { BackupFormatError, BackupVersionError, restoreBackup } from '../../io/backup';
import { buildMonthWorkbook, monthFileName } from '../../io/exportWorkbook';
import { importParsed, monthIdFromFilename, parseBudgetWorkbook, type ParsedWorkbook } from '../../io/importWorkbook';
import { readAsArrayBuffer, readAsText } from '../../io/readFile';
import { shareOrDownload } from '../../io/share';
import { backupNow } from '../actions';

type Confirm =
  | { kind: 'import'; target: MonthId; parsed: ParsedWorkbook }
  | { kind: 'restore'; raw: string }
  | null;

export function MoreScreen({ monthId, onClose }: { monthId: MonthId; onClose(): void }) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();

  const done = (text: string) => setNotice({ ok: true, text });
  const fail = (text: string) => setNotice({ ok: false, text });

  async function doImport(target: MonthId, parsed: ParsedWorkbook, replace: boolean) {
    const { expenseCount, warnings } = await importParsed(target, parsed, { replace });
    done([`Imported ${expenseCount} expenses into ${monthLabel(target)}.`, ...warnings].join(' '));
  }

  async function pickWorkbook(file?: File) {
    if (!file) return;
    try {
      const parsed = await parseBudgetWorkbook(await readAsArrayBuffer(file));
      const target = monthIdFromFilename(file.name) ?? monthId;
      if (await monthHasData(target)) setConfirm({ kind: 'import', target, parsed });
      else await doImport(target, parsed, false);
    } catch {
      fail("This file doesn't look like your budget workbook. It needs Budget and Expenses sheets.");
    }
  }

  async function doRestore(raw: string) {
    try {
      await restoreBackup(raw);
      done('Backup restored.');
    } catch (e) {
      if (e instanceof BackupFormatError || e instanceof BackupVersionError) fail(e.message);
      else fail("This isn't a valid backup file.");
    }
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="more-title">
        <div className="sheet__head">
          <h2 className="sheet__title" id="more-title">Files and backup</h2>
          <button type="button" className="link-btn" onClick={onClose}>Close</button>
        </div>

        {confirm ? (
          <>
            <p className="dialog-text">
              {confirm.kind === 'import' ? `Replace all data in ${monthLabel(confirm.target)}?` : 'This replaces ALL data in the app. Continue?'}
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={async () => {
                  const c = confirm;
                  setConfirm(null);
                  if (c.kind === 'import') await doImport(c.target, c.parsed, true);
                  else await doRestore(c.raw);
                }}
              >
                {confirm.kind === 'import' ? 'Replace month' : 'Replace all data'}
              </button>
              <button type="button" className="btn" onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </>
        ) : (
          <div className="more-list">
            <label className="btn btn--block file-btn">
              Import Excel file
              <input type="file" accept=".xlsx" aria-label="Import Excel file" onChange={(e) => void pickWorkbook(e.target.files?.[0])} />
            </label>
            <button
              type="button"
              className="btn btn--block"
              onClick={async () => {
                try {
                  const outcome = await shareOrDownload(await buildMonthWorkbook(monthId), monthFileName(monthId));
                  if (outcome !== 'cancelled') done(`Exported ${monthFileName(monthId)}.`);
                } catch {
                  fail(`There's nothing to export for ${monthLabel(monthId)} yet.`);
                }
              }}
            >
              Export {monthLabel(monthId)} (.xlsx)
            </button>
            <button
              type="button"
              className="btn btn--block"
              onClick={async () => { if ((await backupNow()) !== 'cancelled') done('Backup saved.'); }}
            >
              Back up now
            </button>
            <label className="btn btn--block file-btn">
              Restore from backup
              <input
                type="file"
                accept=".json,application/json"
                aria-label="Restore from backup"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setConfirm({ kind: 'restore', raw: await readAsText(f) });
                }}
              />
            </label>
          </div>
        )}

        {notice && <p className={`notice ${notice.ok ? 'pos' : 'neg'}`} role="status">{notice.text}</p>}
      </div>
    </>
  );
}
