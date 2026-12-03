import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ruleKey, suggestCategory } from '../../bill/categorise';
import type { ParsedBill } from '../../bill/parse';
import { readBillImages, ReadCancelled } from '../../bill/read';
import { billNote, splitBill } from '../../bill/split';
import { findBillImport, getItemRules, saveBill } from '../../db/bills';
import { CategoryNotInMonthError } from '../../db/errors';
import { useMonthView } from '../../db/hooks';
import { formatLKR } from '../../domain/format';
import { monthIdOf, monthLabel, monthShort, todayISO } from '../../domain/monthId';

interface Props {
  files: File[];
  onClose(): void;
  onSaved(undo: () => Promise<void>, message: string): void;
  /** Open the normal Add expense sheet instead. */
  onManual(): void;
}

/** One line on the review screen: read from the bill (with `code`/`n`) or added by the owner. */
interface Row {
  key: number;
  n?: number;
  code?: string;
  description: string;
  amountText: string;
  categoryId: string;
  /** What the app suggested; a different choice is remembered on save (FR-41). */
  suggested?: string;
  added?: boolean;
}

type Phase =
  | { kind: 'reading'; progress: number }
  | { kind: 'failed'; message: string }
  | { kind: 'review'; bill: ParsedBill };

const NO_ITEMS = "Couldn't read the items in this image. Try a sharper screenshot of the whole bill.";
const NO_ENGINE = "Couldn't load the bill reader. Connect to the internet once so it can download, then try again.";

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toAmount = (s: string) => {
  const v = Number(s.replace(/,/g, '').trim());
  return s.trim() !== '' && Number.isFinite(v) && v > 0 ? v : null;
};
const dayMonth = (date: string) => `${Number(date.slice(8, 10))} ${monthShort(date.slice(0, 7))}`;

/** Adds a whole Keells bill from screenshots: read on the phone, review, save per category (spec §6.9). */
export function BillImportScreen({ files, onClose, onSaved, onManual }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: 'reading', progress: 0 });
  const abort = useRef<AbortController>();

  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    readBillImages(files, (progress) => setPhase({ kind: 'reading', progress }), controller.signal)
      .then((bill) => setPhase(bill.items.length ? { kind: 'review', bill } : { kind: 'failed', message: NO_ITEMS }))
      .catch((e) => { if (!(e instanceof ReadCancelled)) setPhase({ kind: 'failed', message: NO_ENGINE }); });
    return () => controller.abort();
  }, [files]);

  return (
    <>
      <div className="sheet-backdrop" />
      <div className="sheet sheet--bill" role="dialog" aria-modal="true" aria-labelledby="bill-title">
        <div className="sheet__head">
          <h2 className="sheet__title" id="bill-title">Add from a bill</h2>
          {phase.kind !== 'reading' && <button type="button" className="link-btn" onClick={onClose}>Close</button>}
        </div>
        {phase.kind === 'reading' && (
          <div className="bill-reading" aria-live="polite">
            <p className="bill-reading__pct">{Math.round(phase.progress * 100)}%</p>
            <div className="bill-reading__bar" aria-hidden="true"><span style={{ width: `${Math.round(phase.progress * 100)}%` }} /></div>
            <p>Reading your bill…</p>
            <p className="muted bill-reading__small">
              This happens on your phone; the bill isn't uploaded. The first time, the app downloads its reader (about 8 MB).
            </p>
            <button type="button" className="btn btn--block" onClick={() => { abort.current?.abort(); onClose(); }}>Cancel</button>
          </div>
        )}
        {phase.kind === 'failed' && (
          <>
            <p className="dialog-text">{phase.message}</p>
            <div className="actions">
              <button type="button" className="btn btn--primary" onClick={onManual}>Add by hand</button>
              <button type="button" className="btn" onClick={onClose}>Close</button>
            </div>
          </>
        )}
        {phase.kind === 'review' && <Review bill={phase.bill} onSaved={onSaved} />}
      </div>
    </>
  );
}

function Review({ bill, onSaved }: { bill: ParsedBill; onSaved: Props['onSaved'] }) {
  const [date, setDate] = useState(bill.date ?? todayISO());
  const view = useMonthView(monthIdOf(date || todayISO()));
  const rules = useLiveQuery(getItemRules, []);
  const lines = useMemo(() => view?.variable ?? [], [view]);
  const inMonth = useMemo(() => new Set(lines.map((l) => l.categoryId)), [lines]);

  const [rows, setRows] = useState<Row[] | null>(null);
  const nextKey = useRef(0);
  useEffect(() => {
    if (rows || !view || !rules) return;
    setRows(bill.items.map((item) => {
      const suggested = suggestCategory(item, lines, rules) ?? '';
      return {
        key: nextKey.current++, n: item.n, code: item.code, description: item.description,
        amountText: item.amount.toFixed(2), categoryId: suggested, suggested,
      };
    }));
  }, [bill, view, rules, lines, rows]);

  const billRef = bill.billNo
    ? `keells:${bill.billNo}:${bill.date ?? ''}`
    : `keells:${bill.date ?? 'undated'}:${bill.gross ?? bill.net ?? ''}`;
  const earlier = useLiveQuery(() => findBillImport(billRef), [billRef]);

  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  if (!rows) return null;

  const update = (key: number, patch: Partial<Row>) => {
    setConfirm(false);
    setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const category = (r: Row) => (inMonth.has(r.categoryId) ? r.categoryId : '');
  const amounts = rows.map((r) => toAmount(r.amountText));
  const itemsTotal = Math.round(amounts.reduce<number>((s, a) => s + (a ?? 0), 0) * 100) / 100;
  const unpicked = rows.filter((r) => !category(r)).length;
  const badAmounts = amounts.some((a) => a === null) || rows.some((r) => r.added && !r.description.trim());

  const itemDiscountTotal = bill.itemDiscounts.reduce((s, d) => s + d.amount, 0);
  const billDiscount = bill.billDiscounts.length
    ? bill.billDiscounts.reduce((s, d) => s + d.amount, 0)
    : bill.gross !== undefined && bill.net !== undefined ? Math.max(0, bill.gross - itemDiscountTotal - bill.net) : 0;
  const keptItems = new Set(rows.map((r) => r.n));
  const itemDiscounts = bill.itemDiscounts.filter((d) => keptItems.has(d.n));

  const ready = unpicked === 0 && !badAmounts && rows.length > 0;
  const split = ready
    ? splitBill(rows.map((r, i) => ({ n: r.n, amount: amounts[i]!, categoryId: category(r) })), itemDiscounts, billDiscount)
    : null;
  const groups = split ? [...split.byCategory].filter(([, amount]) => amount > 0) : [];
  const matches = bill.gross !== undefined && Math.abs(itemsTotal - bill.gross) < 0.005;

  async function save(force = false) {
    if (!split || saving) return;
    if (!force && (!matches || earlier)) { setConfirm(true); return; }
    setSaving(true);
    setError(undefined);
    const names = (id: string) => rows!.filter((r) => category(r) === id).map((r) => r.description);
    const learned = rows!.filter((r) => !r.added && r.categoryId !== r.suggested);
    try {
      const undo = await saveBill({
        date, billRef,
        groups: groups.map(([categoryId, amount]) => ({ categoryId, amount, note: billNote(date, names(categoryId)) })),
        rules: learned.map((r) => ({ key: ruleKey(r), label: r.description, categoryId: r.categoryId })),
      });
      onSaved(undo, `Saved ${groups.length} expense${groups.length === 1 ? '' : 's'} from your Keells bill`);
    } catch (e) {
      setError(e instanceof CategoryNotInMonthError
        ? `"${e.categoryName}" isn't in ${monthLabel(e.monthId)}. Pick another category or date.`
        : (e as Error).message);
      setSaving(false);
    }
  }

  const options = (
    <>
      <option value="" disabled>Pick a category</option>
      {lines.map((l) => <option key={l.categoryId} value={l.categoryId}>{l.name}</option>)}
    </>
  );

  return (
    <div className="bill">
      {earlier && <p className="bill-note" role="status">This bill was already added on {dayMonth(earlier.date)}.</p>}

      <label className="bill-date">
        Bill date
        <input className="input input--date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setConfirm(false); }} />
      </label>
      {!bill.date && <p className="muted bill-small">The date wasn't found on the bill, so today is used.</p>}

      <ul className="bill-items" aria-label="Items">
        {rows.map((r) => {
          const label = r.added ? 'new item' : r.description;
          const bad = toAmount(r.amountText) === null;
          return (
            <li key={r.key} className={`bill-item${category(r) ? '' : ' bill-item--todo'}`}>
              <div className="bill-item__top">
                {r.added ? (
                  <input
                    className="input bill-item__name-input" aria-label="Name of new item" placeholder="Item name"
                    value={r.description} onChange={(e) => update(r.key, { description: e.target.value })}
                  />
                ) : (
                  <span className="bill-item__name">{r.description}</span>
                )}
                <input
                  className={`input bill-item__amount${bad ? ' input--bad' : ''}`} type="text" inputMode="decimal"
                  aria-label={`Amount for ${label}`} value={r.amountText}
                  onChange={(e) => update(r.key, { amountText: e.target.value })}
                />
              </div>
              <div className="bill-item__bottom">
                <select
                  className="input bill-item__cat" aria-label={`Category for ${label}`} value={category(r)}
                  onChange={(e) => update(r.key, { categoryId: e.target.value })}
                >
                  {options}
                </select>
                <button
                  type="button" className="link-btn bill-item__remove" aria-label={`Remove ${label}`}
                  onClick={() => { setConfirm(false); setRows(rows.filter((x) => x.key !== r.key)); }}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button" className="link-btn"
        onClick={() => setRows([...rows, { key: nextKey.current++, description: '', amountText: '', categoryId: '', added: true }])}
      >
        + Add a missing item
      </button>

      {(bill.itemDiscounts.length > 0 || bill.billDiscounts.length > 0) && (
        <>
          <h3 className="bill-heading">Discounts</h3>
          <ul className="bill-lines" aria-label="Discounts">
            {bill.itemDiscounts.map((d) => (
              <li key={`i${d.n}`}>
                <span>{bill.items.find((i) => i.n === d.n)?.description ?? `Item ${d.n}`}</span>
                <span>−{money(d.amount)}</span>
              </li>
            ))}
            {bill.billDiscounts.map((d, i) => (
              <li key={`b${i}`}><span>{d.label || 'Bill discount'}</span><span>−{money(d.amount)}</span></li>
            ))}
          </ul>
        </>
      )}

      <p className={`bill-check${matches ? '' : ' bill-check--warn'}`} role="status">
        {matches
          ? 'Items add up to the bill total ✓'
          : bill.gross === undefined
            ? `Items add up to ${money(itemsTotal)}. The bill total wasn't found, so check the amounts.`
            : `Items add up to ${money(itemsTotal)} but the bill says ${money(bill.gross)}. Check the amounts or add a missing item.`}
      </p>

      {split && (
        <>
          <h3 className="bill-heading">Saved as</h3>
          <ul className="bill-lines" aria-label="Saved as">
            {groups.map(([id, amount]) => (
              <li key={id}><span>{lines.find((l) => l.categoryId === id)?.name}</span><span>{formatLKR(amount)}</span></li>
            ))}
          </ul>
          <p className="bill-paid">You paid {formatLKR(split.total)}</p>
        </>
      )}

      {unpicked > 0 && <p className="bill-todo">Pick a category for {unpicked} item{unpicked === 1 ? '' : 's'}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {confirm ? (
        <div className="bill-confirm">
          <p className="dialog-text">
            {earlier ? 'This bill was added before. Add it again?' : "The items don't match the bill total. Save them anyway?"}
          </p>
          <div className="actions">
            <button type="button" className="btn btn--primary" onClick={() => void save(true)}>
              {earlier ? 'Add anyway' : 'Save anyway'}
            </button>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn--primary btn--block btn--save" disabled={!ready || saving} onClick={() => void save()}>
          {split ? `Save ${groups.length} expense${groups.length === 1 ? '' : 's'}` : 'Save'}
        </button>
      )}
    </div>
  );
}
