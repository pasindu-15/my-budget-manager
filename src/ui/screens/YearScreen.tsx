import { useLiveQuery } from 'dexie-react-hooks';
import { loadMonthView } from '../../db/months';
import { yearSummary, type MonthView } from '../../domain/calc';
import { formatLKR } from '../../domain/format';
import { monthShort, monthsOfYear } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';
import { resultText, signClass } from '../components/ResultText';

interface Props {
  year: number;
  onChangeYear(y: number): void;
  onOpenMonth(m: MonthId): void;
}

export function YearScreen({ year, onChangeYear, onOpenMonth }: Props) {
  const summary = useLiveQuery(async () => {
    const months = monthsOfYear(year);
    const views = new Map<MonthId, MonthView>();
    for (const m of months) {
      const v = await loadMonthView(m);
      if (v) views.set(m, v);
    }
    return yearSummary(months, views);
  }, [year]);

  return (
    <section>
      <div className="month-nav">
        <button type="button" className="month-nav__arrow" aria-label="Previous year" onClick={() => onChangeYear(year - 1)}>‹</button>
        <span className="month-nav__label">{year}</span>
        <button type="button" className="month-nav__arrow" aria-label="Next year" onClick={() => onChangeYear(year + 1)}>›</button>
      </div>
      {summary && (
        <>
          <header className="screen-head">
            <p className={`screen-head__figure ${signClass(summary.total)}`} style={{ fontSize: 28 }}>
              Year total: {summary.total < 0 ? 'Overspent' : 'Saved'} {formatLKR(Math.abs(summary.total))}
            </p>
          </header>
          <ul className="rows">
            {summary.rows.map((r) => (
              <li key={r.monthId}>
                <button type="button" className="year-row" disabled={r.result === null} onClick={() => onOpenMonth(r.monthId)}>
                  <span>{monthShort(r.monthId)}</span>
                  {r.result === null ? (
                    <span className="muted">—</span>
                  ) : (
                    <span className={signClass(r.result)}>{resultText(r.monthId, r.result)}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
