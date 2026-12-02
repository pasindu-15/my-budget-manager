import type { Progress } from '../../domain/calc';

/** Green until the limit is reached, red once it is passed. */
export function ProgressBar({ progress }: { progress: Progress }) {
  const label = progress.pct === null ? (progress.over ? 'Over' : '—') : `${progress.pct}%`;
  return (
    <div
      className={`bar ${progress.over ? 'bar--over' : 'bar--ok'}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress.fill * 100)}
      aria-valuetext={label}
      data-over={String(progress.over)}
    >
      <div className="bar__track">
        <div className="bar__fill" style={{ width: `${Math.round(progress.fill * 1000) / 10}%` }} />
      </div>
      <span className="bar__pct">{label}</span>
    </div>
  );
}
