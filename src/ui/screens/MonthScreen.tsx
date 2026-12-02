import { useState } from 'react';
import { useMonthView } from '../../db/hooks';
import { formatLKR } from '../../domain/format';
import type { MonthId } from '../../domain/types';
import { ProgressBar } from '../components/ProgressBar';

interface Props {
  monthId: MonthId;
  onAdd(categoryId?: string): void;
  onShowExpenses(): void;
}

export function MonthScreen({ monthId, onAdd, onShowExpenses }: Props) {
  const view = useMonthView(monthId);
  const [showFixed, setShowFixed] = useState(false);
  if (!view) return null;

  return (
    <section>
      <header className="screen-head">
        <p className="screen-head__label">Budget left</p>
        <p className={`screen-head__figure ${view.result < 0 ? 'neg' : 'pos'}`}>{formatLKR(view.result)}</p>
        <p className="screen-head__sub">
          Spent {formatLKR(view.variableSpent)} of {formatLKR(view.variableLimit)} on day-to-day
        </p>
      </header>

      <ul className="rows">
        {view.variable.map((line) => (
          <li key={line.categoryId}>
            <button type="button" className="row" onClick={() => onAdd(line.categoryId)}>
              <span className="row__top">
                <span className="row__name">{line.name}</span>
                <span className="row__figures">
                  <strong className={line.progress.over ? 'neg' : undefined}>{formatLKR(line.spent)}</strong> / {formatLKR(line.limit)}
                </span>
              </span>
              <ProgressBar progress={line.progress} />
            </button>
          </li>
        ))}
      </ul>

      {view.fixed.length > 0 && (
        <div className="fixed">
          <button type="button" className="fixed__toggle" aria-expanded={showFixed} onClick={() => setShowFixed((s) => !s)}>
            <span>{showFixed ? '▾' : '▸'} Fixed commitments</span>
            <span>{formatLKR(view.fixedTotal)}</span>
          </button>
          {showFixed && (
            <ul className="fixed__list">
              {view.fixed.map((l) => (
                <li key={l.categoryId}><span>{l.name}</span><span>{formatLKR(l.limit)}</span></li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p><button type="button" className="btn btn--block" onClick={onShowExpenses}>View expenses</button></p>
    </section>
  );
}
