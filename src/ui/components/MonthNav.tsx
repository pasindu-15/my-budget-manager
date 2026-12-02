import { monthLabel, nextMonthId, prevMonthId } from '../../domain/monthId';
import type { MonthId } from '../../domain/types';

export function MonthNav({ monthId, onChange }: { monthId: MonthId; onChange(m: MonthId): void }) {
  return (
    <div className="month-nav">
      <button type="button" className="month-nav__arrow" aria-label="Previous month" onClick={() => onChange(prevMonthId(monthId))}>‹</button>
      <label className="month-nav__label">
        {monthLabel(monthId)}
        <input
          type="month"
          aria-label="Pick a month"
          value={monthId}
          onChange={(e) => e.target.value && onChange(e.target.value)}
        />
      </label>
      <button type="button" className="month-nav__arrow" aria-label="Next month" onClick={() => onChange(nextMonthId(monthId))}>›</button>
    </div>
  );
}
