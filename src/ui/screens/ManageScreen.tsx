import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { deleteItemRule } from '../../db/bills';
import { addCategory, deleteCategory, moveCategory, renameCategory, setLimit } from '../../db/categories';
import { db } from '../../db/db';
import { DuplicateNameError, InvalidAmountError } from '../../db/errors';
import { useMonthView } from '../../db/hooks';
import type { LineView } from '../../domain/calc';
import { formatLKR } from '../../domain/format';
import { monthLabel, nextMonthId } from '../../domain/monthId';
import type { CategoryKind, MonthId } from '../../domain/types';
import { MonthNav } from '../components/MonthNav';

type Panel = { mode: 'add'; kind: CategoryKind } | { mode: 'edit'; line: LineView } | null;
type Confirm = { line: LineView; text: string } | null;

const DUPLICATE = 'A category with this name already exists.';

function Editor({ monthId, panel, onDone }: { monthId: MonthId; panel: NonNullable<Panel>; onDone(): void }) {
  const editing = panel.mode === 'edit' ? panel.line : null;
  const [name, setName] = useState(editing?.name ?? '');
  const [limit, setLimitText] = useState(editing ? String(editing.limit) : '');
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<Confirm>(null);

  async function save() {
    const value = limit.trim() === '' ? 0 : Number(limit.replace(/,/g, ''));
    if (!name.trim()) return setError('Enter a name.');
    if (!Number.isInteger(value) || value < 0) return setError('Enter the limit as a whole number, 0 or more.');
    try {
      if (panel.mode === 'add') {
        await addCategory(monthId, { name, kind: panel.kind, limit: value });
      } else {
        if (name.trim() !== panel.line.name) await renameCategory(panel.line.categoryId, name);
        if (value !== panel.line.limit) await setLimit(monthId, panel.line.categoryId, value);
      }
      onDone();
    } catch (e) {
      if (e instanceof DuplicateNameError) setError(DUPLICATE);
      else if (e instanceof InvalidAmountError) setError(e.message);
      else throw e;
    }
  }

  async function askDelete(line: LineView) {
    const used = await db.expenses.where('monthId').equals(monthId).filter((e) => e.categoryId === line.categoryId).count();
    const text = used
      ? `"${line.name}" has expenses in ${monthLabel(monthId)}. It stays this month and is removed from ${monthLabel(nextMonthId(monthId))} onwards. Past months keep it.`
      : `Remove "${line.name}" from ${monthLabel(monthId)} onwards? Past months keep it.`;
    setConfirm({ line, text });
  }

  const title = panel.mode === 'add'
    ? panel.kind === 'variable' ? 'New day-to-day category' : 'New fixed commitment'
    : `Edit ${panel.line.name}`;

  return (
    <>
      <div className="sheet-backdrop" onClick={onDone} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet__head">
          <h2 className="sheet__title">{title}</h2>
          <button type="button" className="link-btn" onClick={onDone}>Close</button>
        </div>
        {confirm ? (
          <>
            <p className="dialog-text">{confirm.text}</p>
            <div className="actions">
              <button type="button" className="btn btn--primary" onClick={async () => { await deleteCategory(monthId, confirm.line.categoryId); onDone(); }}>
                Confirm delete
              </button>
              <button type="button" className="btn" onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </>
        ) : (
          <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <label>Name<input className="input" value={name} onChange={(e) => { setName(e.target.value); setError(undefined); }} /></label>
            <label>
              Limit
              <input className="input" inputMode="numeric" value={limit} onChange={(e) => { setLimitText(e.target.value); setError(undefined); }} />
            </label>
            {editing && <p className="muted" style={{ margin: 0, fontSize: 14 }}>A new limit applies to {monthLabel(monthId)} and months created after it.</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn--primary">Save</button>
            {editing && (
              <div className="actions">
                <button type="button" className="btn" onClick={() => void moveCategory(monthId, editing.categoryId, 'up').then(onDone)}>Move up</button>
                <button type="button" className="btn" onClick={() => void moveCategory(monthId, editing.categoryId, 'down').then(onDone)}>Move down</button>
                <button type="button" className="btn btn--danger" onClick={() => void askDelete(editing)}>Delete</button>
              </div>
            )}
          </form>
        )}
      </div>
    </>
  );
}

function Section({ title, addLabel, lines, onAdd, onEdit }: {
  title: string; addLabel: string; lines: LineView[]; onAdd(): void; onEdit(l: LineView): void;
}) {
  return (
    <>
      <h2 className="section-title">
        {title}
        <button type="button" className="link-btn" aria-label={addLabel} onClick={onAdd}>+ Add</button>
      </h2>
      <ul className="rows">
        {lines.map((l) => (
          <li key={l.categoryId}>
            <button type="button" className="manage-row" onClick={() => onEdit(l)}>
              <span>{l.name}</span>
              <span className="muted">{formatLKR(l.limit)} ›</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Categories the owner chose for bill items, used for the next bill (spec FR-41). */
function BillRules() {
  const rules = useLiveQuery(async () => {
    const [list, categories] = await Promise.all([db.itemRules.toArray(), db.categories.toArray()]);
    const names = new Map(categories.map((c) => [c.id, c.name]));
    return list
      .map((r) => ({ ...r, categoryName: names.get(r.categoryId) ?? '—' }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, []);
  if (!rules?.length) return null;
  return (
    <>
      <h2 className="section-title">Bill item rules</h2>
      <p className="muted" style={{ margin: '2px 0 0', fontSize: 14 }}>Where items from your bills go, as you chose them.</p>
      <ul className="rows">
        {rules.map((r) => (
          <li key={r.id} className="rule-row">
            <span className="rule-row__text">
              <span>{r.label}</span>
              <span className="muted">→ {r.categoryName}</span>
            </span>
            <button type="button" className="link-btn" aria-label={`Forget ${r.label}`} onClick={() => void deleteItemRule(r.id)}>Forget</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ManageScreen({ monthId, onChangeMonth }: { monthId: MonthId; onChangeMonth(m: MonthId): void }) {
  const view = useMonthView(monthId);
  const [panel, setPanel] = useState<Panel>(null);

  return (
    <section>
      <MonthNav monthId={monthId} onChange={onChangeMonth} />
      {view && (
        <>
          <Section
            title="Day-to-day categories" addLabel="Add day-to-day category" lines={view.variable}
            onAdd={() => setPanel({ mode: 'add', kind: 'variable' })} onEdit={(line) => setPanel({ mode: 'edit', line })}
          />
          <Section
            title="Fixed commitments" addLabel="Add fixed commitment" lines={view.fixed}
            onAdd={() => setPanel({ mode: 'add', kind: 'fixed' })} onEdit={(line) => setPanel({ mode: 'edit', line })}
          />
          <p className="footer-totals">
            Day-to-day {formatLKR(view.variableLimit)} · Fixed {formatLKR(view.fixedTotal)} · Total {formatLKR(view.totalBudget)}
          </p>
          <BillRules />
        </>
      )}
      {panel && <Editor key={JSON.stringify(panel)} monthId={monthId} panel={panel} onDone={() => setPanel(null)} />}
    </section>
  );
}
