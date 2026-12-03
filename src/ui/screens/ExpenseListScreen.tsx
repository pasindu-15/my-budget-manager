import { useCallback, useMemo, useRef, useState } from 'react';
import { deleteExpense, restoreExpense } from '../../db/expenses';
import { useMonthExpenses, useMonthView, type ExpenseRow } from '../../db/hooks';
import { formatLKR } from '../../domain/format';
import { monthLabel } from '../../domain/monthId';
import type { Expense, MonthId } from '../../domain/types';
import { UndoToast } from '../components/UndoToast';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DAYS[dt.getDay()]} ${d} ${MONTHS[m - 1]}`;
}

const OPS: Record<string, string> = { '+': '+', '-': '−', '−': '−', '*': '×', '×': '×' };

/**
 * "2500+7000*2" → "2,500 + 7,000 × 2". The space before each operator is non-breaking,
 * so a long sum wraps after an operator and never splits a number.
 */
export function formatExpression(expr: string): string {
  const tokens = expr.replace(/^=/, '').match(/\d+|[+\-−*×]/g) ?? [];
  return tokens.map((t) => (t in OPS ? `\u00a0${OPS[t]} ` : formatLKR(Number(t)))).join('');
}

const SWIPE_REVEAL = 80;

function Row({ e, onEdit, onDelete }: { e: ExpenseRow; onEdit(): void; onDelete(): void }) {
  const [menu, setMenu] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);

  return (
    <li className="expense" data-testid="expense-row">
      {revealed && (
        <button type="button" className="expense__swipe-delete" onClick={onDelete}>Delete</button>
      )}
      <div
        className="expense__body"
        style={{ transform: `translateX(${revealed ? -88 : Math.min(0, dx)}px)` }}
        onPointerDown={(ev) => { start.current = ev.clientX; }}
        onPointerMove={(ev) => { if (start.current !== null) setDx(ev.clientX - start.current); }}
        onPointerUp={() => {
          if (start.current !== null) setRevealed(dx < -SWIPE_REVEAL ? true : dx > 20 ? false : revealed);
          start.current = null;
          setDx(0);
        }}
        onPointerCancel={() => { start.current = null; setDx(0); }}
      >
        <button type="button" className="expense__main" onClick={() => (revealed ? setRevealed(false) : onEdit())}>
          <span className="row__name">{e.categoryName}</span>
          {e.note && <span className="expense__note">{e.note}</span>}
          {e.amountExpr && <span className="expense__expr">{formatExpression(e.amountExpr)}</span>}
        </button>
        <span className="expense__amount amount">{formatLKR(e.amount)}</span>
        <button type="button" className="link-btn" aria-label="Actions" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>⋯</button>
      </div>
      {menu && (
        <div className="menu">
          <button type="button" className="btn" onClick={() => { setMenu(false); onEdit(); }}>Edit</button>
          <button type="button" className="btn btn--danger" onClick={() => { setMenu(false); onDelete(); }}>Delete</button>
        </div>
      )}
    </li>
  );
}

interface Props {
  monthId: MonthId;
  onBack(): void;
  onEdit(e: Expense): void;
}

export function ExpenseListScreen({ monthId, onBack, onEdit }: Props) {
  const expenses = useMonthExpenses(monthId);
  const view = useMonthView(monthId);
  const [filter, setFilter] = useState('');
  const [undo, setUndo] = useState<{ message: string; row: Expense } | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  const groups = useMemo(() => {
    const rows = (expenses ?? []).filter((e) => !filter || e.categoryId === filter);
    const byDate = new Map<string, ExpenseRow[]>();
    for (const e of [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)) {
      byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
    }
    return [...byDate.entries()];
  }, [expenses, filter]);

  async function remove(e: ExpenseRow) {
    const { categoryName: _name, ...row } = e;
    await deleteExpense(row.id);
    setUndo({ message: `Deleted ${formatLKR(e.amount)} from ${e.categoryName}`, row });
  }

  return (
    <section>
      <div className="toolbar">
        <button type="button" className="link-btn" onClick={onBack}>‹ Back</button>
        <h2 className="sheet__title">Expenses, {monthLabel(monthId)}</h2>
      </div>
      <label className="form" style={{ marginBottom: 8 }}>
        Category
        <select className="input" value={filter} onChange={(ev) => setFilter(ev.target.value)}>
          <option value="">All</option>
          {(view?.variable ?? []).map((l) => (
            <option key={l.categoryId} value={l.categoryId}>{l.name}</option>
          ))}
        </select>
      </label>

      {expenses && groups.length === 0 && <p className="empty">No expenses</p>}
      {groups.map(([date, rows]) => (
        <div className="day" key={date}>
          <div className="day__head">
            <span>{dayLabel(date)}</span>
            <span data-testid="day-total">{formatLKR(rows.reduce((s, r) => s + r.amount, 0))}</span>
          </div>
          <ul className="rows">
            {rows.map((e) => (
              <Row key={e.id} e={e} onEdit={() => onEdit(e)} onDelete={() => void remove(e)} />
            ))}
          </ul>
        </div>
      ))}

      {undo && (
        <UndoToast
          message={undo.message}
          onTimeout={clearUndo}
          onUndo={() => { void restoreExpense(undo.row); setUndo(null); }}
        />
      )}
    </section>
  );
}
