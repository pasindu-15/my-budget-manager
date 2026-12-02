import { useState } from 'react';
import { monthHasData } from '../../db/months';
import { monthLabel } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';
import { BackupFormatError, BackupVersionError, restoreBackup } from '../../io/backup';
import { buildMonthWorkbook, monthFileName } from '../../io/exportWorkbook';
import { importParsed, monthIdFromFilename, parseBudgetWorkbook, type ParsedWorkbook } from '../../io/importWorkbook';
import { readAsArrayBuffer, readAsText } from '../../io/readFile';
import { shareOrDownload } from '../../io/share';
import { prepareBackup, recordBackup, type PreparedFile } from '../actions';

type Step =
  | { kind: 'pick-month'; parsed: ParsedWorkbook; target: MonthId; fileName: string }
  | { kind: 'confirm-import'; parsed: ParsedWorkbook; target: MonthId }
  | { kind: 'confirm-restore'; raw: string }
  | { kind: 'share'; file: PreparedFile }
  | null;

export function MoreScreen({ monthId, onClose }: { monthId: MonthId; onClose(): void }) {
  const [step, setStep] = useState<Step>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();

  const done = (text: string) => setNotice({ ok: true, text });
  const fail = (text: string) => setNotice({ ok: false, text });

  async function doImport(target: MonthId, parsed: ParsedWorkbook, replace: boolean) {
    const { expenseCount, warnings } = await importParsed(target, parsed, { replace });
    done([`Imported ${expenseCount} expenses into ${monthLabel(target)}.`, ...warnings].join(' '));
  }

  async function startImport(target: MonthId, parsed: ParsedWorkbook) {
    setStep(null);
    if (await monthHasData(target)) setStep({ kind: 'confirm-import', parsed, target });
    else await doImport(target, parsed, false);
  }

  async function pickWorkbook(file?: File) {
    if (!file) return;
    setNotice(undefined);
    try {
      const parsed = await parseBudgetWorkbook(await readAsArrayBuffer(file));
      setStep({ kind: 'pick-month', parsed, target: monthIdFromFilename(file.name) ?? monthId, fileName: file.name });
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

  async function share(file: PreparedFile) {
    try {
      const outcome = await shareOrDownload(file.blob, file.filename);
      if (outcome === 'cancelled') return;
      if (file.kind === 'backup') await recordBackup();
      setStep(null);
      done(file.kind === 'backup' ? 'Backup saved.' : `Exported ${file.filename}.`);
    } catch (e) {
      fail(`Couldn't share the file: ${(e as Error).message}`);
    }
  }

  let body;
  if (step?.kind === 'pick-month') {
    body = (
      <div className="form">
        <label>
          Import into which month?
          <input
            className="input"
            type="month"
            value={step.target}
            onChange={(e) => e.target.value && setStep({ ...step, target: e.target.value })}
          />
        </label>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>{step.fileName}</p>
        <div className="actions">
          <button type="button" className="btn btn--primary" onClick={() => void startImport(step.target, step.parsed)}>Import</button>
          <button type="button" className="btn" onClick={() => setStep(null)}>Cancel</button>
        </div>
      </div>
    );
  } else if (step?.kind === 'confirm-import' || step?.kind === 'confirm-restore') {
    body = (
      <>
        <p className="dialog-text">
          {step.kind === 'confirm-import' ? `Replace all data in ${monthLabel(step.target)}?` : 'This replaces ALL data in the app. Continue?'}
        </p>
        <div className="actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={async () => {
              setStep(null);
              if (step.kind === 'confirm-import') await doImport(step.target, step.parsed, true);
              else await doRestore(step.raw);
            }}
          >
            {step.kind === 'confirm-import' ? 'Replace month' : 'Replace all data'}
          </button>
          <button type="button" className="btn" onClick={() => setStep(null)}>Cancel</button>
        </div>
      </>
    );
  } else if (step?.kind === 'share') {
    body = (
      <div className="more-list">
        <p className="dialog-text">Ready. Choose where to save it, for example Files or iCloud Drive.</p>
        <button type="button" className="btn btn--primary btn--block" onClick={() => void share(step.file)}>
          Share {step.file.filename}
        </button>
        <button type="button" className="btn btn--block" onClick={() => setStep(null)}>Cancel</button>
      </div>
    );
  } else {
    body = (
      <div className="more-list">
        <label className="btn btn--block file-btn">
          Import Excel file
          <input
            type="file"
            accept=".xlsx"
            aria-label="Import Excel file"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickWorkbook(f); }}
          />
        </label>
        <button
          type="button"
          className="btn btn--block"
          onClick={async () => {
            setNotice(undefined);
            try {
              setStep({ kind: 'share', file: { kind: 'export', blob: await buildMonthWorkbook(monthId), filename: monthFileName(monthId) } });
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
          onClick={async () => { setNotice(undefined); setStep({ kind: 'share', file: await prepareBackup() }); }}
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
              e.target.value = '';
              if (f) setStep({ kind: 'confirm-restore', raw: await readAsText(f) });
            }}
          />
        </label>
      </div>
    );
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="more-title">
        <div className="sheet__head">
          <h2 className="sheet__title" id="more-title">Files and backup</h2>
          <button type="button" className="link-btn" onClick={onClose}>Close</button>
        </div>
        {body}
        {notice && <p className={`notice ${notice.ok ? 'pos' : 'neg'}`} role="status">{notice.text}</p>}
      </div>
    </>
  );
}
