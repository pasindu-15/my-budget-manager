import { useLiveQuery } from 'dexie-react-hooks';
import { Fragment } from 'react';
import { loadMonthView, previewMonthView } from '../../db/months';
import { compareMonths } from '../../domain/calc';
import { formatLKR } from '../../domain/format';
import { monthIdOf, monthName, prevMonthId, todayISO } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';
import { MonthNav } from '../components/MonthNav';
import { ProgressBar } from '../components/ProgressBar';
import { resultText, signClass } from '../components/ResultText';

const arrow = (d: number) => (d > 0 ? '▲' : '▼');

export function SummaryScreen({ monthId, onChangeMonth }: { monthId: MonthId; onChangeMonth(m: MonthId): void }) {
  const data = useLiveQuery(async () => {
    // The current or a future month previews its budget; an unsaved past month shows nothing.
    const current = monthId >= monthIdOf(todayISO());
    const [view, previous] = await Promise.all([
      current ? previewMonthView(monthId) : loadMonthView(monthId),
      loadMonthView(prevMonthId(monthId)),
    ]);
    return { view, previous };
  }, [monthId]);

  const view = data?.view;
  const cmp = view ? compareMonths(view, data?.previous) : null;
  const deltas = new Map(cmp?.byCategory.map((c) => [c.categoryId, c.delta]));
  const prevName = monthName(prevMonthId(monthId));

  return (
    <section>
      <MonthNav monthId={monthId} onChange={onChangeMonth} />
      {data && !view && <p className="empty">No budget for this month yet.</p>}
      {view && (
        <>
          <header className="screen-head">
            <p className={`screen-head__figure ${signClass(view.result)}`} style={{ fontSize: 32 }}>
              {resultText(monthId, view.result)}
            </p>
            {cmp && (
              <p className="screen-head__sub">
                {cmp.totalDelta === 0
                  ? `vs ${prevName}: same spending`
                  : `vs ${prevName}: ${arrow(cmp.totalDelta)} ${formatLKR(Math.abs(cmp.totalDelta))} ${cmp.totalDelta > 0 ? 'more' : 'less'} spent`}
              </p>
            )}
          </header>

          <table className="table">
            <thead>
              <tr><th>Category</th><th>Limit</th><th>Spent</th><th>Left</th></tr>
            </thead>
            <tbody>
              {view.variable.map((l) => {
                const d = deltas.get(l.categoryId);
                return (
                  <Fragment key={l.categoryId}>
                    <tr>
                      <td>
                        {l.name}
                        {!!d && <span className="delta">{arrow(d)} {formatLKR(Math.abs(d))}</span>}
                      </td>
                      <td>{formatLKR(l.limit)}</td>
                      <td>{formatLKR(l.spent)}</td>
                      <td data-testid={`left-${l.name}`} className={signClass(l.left)}>{formatLKR(l.left)}</td>
                    </tr>
                    <tr className="table__bar"><td colSpan={4}><ProgressBar progress={l.progress} /></td></tr>
                  </Fragment>
                );
              })}
              <tr className="table__total">
                <td>Day-to-day</td><td>{formatLKR(view.variableLimit)}</td><td>{formatLKR(view.variableSpent)}</td>
                <td className={signClass(view.variableLimit - view.variableSpent)}>{formatLKR(view.variableLimit - view.variableSpent)}</td>
              </tr>
              <tr className="table__total">
                <td>Fixed commitments</td><td>{formatLKR(view.fixedTotal)}</td><td>{formatLKR(view.fixedTotal)}</td><td>0</td>
              </tr>
              <tr className="table__total">
                <td>Overall</td><td>{formatLKR(view.totalBudget)}</td><td>{formatLKR(view.totalSpent)}</td>
                <td className={signClass(view.result)}>{formatLKR(view.result)}</td>
              </tr>
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
