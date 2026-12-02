import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { CategoryNotInMonthError } from '../../db/errors';
import { addExpense, categoryUsage, deleteExpense, restoreExpense, updateExpense } from '../../db/expenses';
import { useMonthView } from '../../db/hooks';
import { evaluateExpression } from '../../domain/expression';
import { formatLKR } from '../../domain/format';
import { monthIdOf, monthLabel, todayISO } from '../../domain/monthId';
import type { Expense, MonthId } from '../../domain/types';
import { applyKey, Keypad } from '../components/Keypad';

interface Props {
  monthId: MonthId;
  categoryId?: string;
  expense?: Expense;
  onClose(): void;
  onSaved(undo: () => Promise<void>, message: string): void;
}

const toDisplay = (expr: string) => expr.replace(/\*/g, '×').replace(/-/g, '−');
const toStored = (expr: string) => expr.replace(/×/g, '*').replace(/−/g, '-');

function defaultDate(monthId: MonthId): string {
  const today = todayISO();
  return monthIdOf(today) === monthId ? today : `${monthId}-01`;
}

export function AddExpenseSheet({ monthId, categoryId, expense, onClose, onSaved }: Props) {
  const view = useMonthView(expense?.monthId ?? monthId);
  const usage = useLiveQuery(categoryUsage, []);
  const [selected, setSelected] = useState(expense?.categoryId ?? categoryId);
  const [expr, setExpr] = useState(expense ? toDisplay(expense.amountExpr ?? String(expense.amount)) : '');
  const [date, setDate] = useState(expense?.date ?? defaultDate(monthId));
  const [note, setNote] = useState(expense?.note ?? '');
  const [saveError, setSaveError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    const lines = view?.variable ?? [];
    return [...lines].sort((a, b) => (usage?.get(b.categoryId) ?? 0) - (usage?.get(a.categoryId) ?? 0) || a.sortOrder - b.sortOrder);
  }, [view, usage]);

  const result = evaluateExpression(expr);
  const amountError = !expr ? undefined : !result.ok ? result.error : result.value <= 0 ? 'Must be more than 0' : undefined;
  const canSave = !!selected && result.ok && result.value > 0 && !!date && !saving;

  async function save() {
    if (!canSave || !result.ok) return;
    setSaving(true);
    setSaveError(undefined);
    const stored = toStored(expr);
    const input = {
      date, categoryId: selected!, amount: result.value,
      amountExpr: /[+\-*]/.test(stored) ? stored : undefined, note,
    };
    const name = categories.find((c) => c.categoryId === selected)?.name ?? '';
    try {
      if (expense) {
        await updateExpense(expense.id, input);
        onSaved(() => restoreExpense(expense), `Updated ${formatLKR(result.value)} in ${name}`);
      } else {
        const id = await addExpense(input);
        onSaved(async () => { await deleteExpense(id); }, `Saved ${formatLKR(result.value)} to ${name}`);
      }
    } catch (e) {
      if (e instanceof CategoryNotInMonthError) {
        setSaveError(`"${e.categoryName}" isn't in ${monthLabel(e.monthId)}. Pick another category or date.`);
      } else {
        setSaveError((e as Error).message);
      }
      setSaving(false);
    }
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="add-title">
        <div className="sheet__head">
          <h2 className="sheet__title" id="add-title">{expense ? 'Edit expense' : 'Add expense'}</h2>
          <button type="button" className="link-btn" onClick={onClose}>Close</button>
        </div>

        <div className="chips" aria-label="Category">
          {categories.map((c) => (
            <button
              key={c.categoryId}
              type="button"
              className="chip"
              aria-pressed={selected === c.categoryId}
              onClick={() => setSelected(c.categoryId)}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="amount-display" aria-live="polite">
          <div className="amount-display__expr">{expr || <span className="muted">0</span>}</div>
          {amountError && <div className="amount-display__error">{amountError}</div>}
          {!amountError && result.ok && <div className="amount-display__result">= {formatLKR(result.value)}</div>}
        </div>

        <div className="field-row">
          <input className="input" type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input className="input" type="text" aria-label="Note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        <Keypad onKey={(key) => setExpr((prev) => applyKey(prev, key))} />

        {saveError && <p className="form-error" role="alert">{saveError}</p>}
        <button type="button" className="btn btn--primary btn--block" disabled={!canSave} onClick={save}>Save</button>
      </div>
    </>
  );
}
