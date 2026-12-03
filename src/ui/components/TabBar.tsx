export type Tab = 'month' | 'summary' | 'year' | 'manage';

const LEFT: { id: Tab; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'summary', label: 'Summary' },
];
const RIGHT: { id: Tab; label: string }[] = [
  { id: 'year', label: 'Year' },
  { id: 'manage', label: 'Manage' },
];

interface Props {
  tab: Tab;
  onChange(t: Tab): void;
  onAdd(): void;
}

/** Bottom bar. Add sits in the middle so it is one thumb away on every tab and never covers a figure. */
export function TabBar({ tab, onChange, onAdd }: Props) {
  const tabButton = (t: { id: Tab; label: string }) => (
    <button
      key={t.id}
      type="button"
      className="tabbar__tab"
      aria-current={tab === t.id ? 'page' : undefined}
      onClick={() => onChange(t.id)}
    >
      {t.label}
    </button>
  );
  return (
    <nav className="tabbar" aria-label="Sections">
      <div className="tabbar__inner">
        {LEFT.map(tabButton)}
        <button type="button" className="tabbar__add" aria-label="Add expense" onClick={onAdd}>
          <span aria-hidden="true">+</span>
        </button>
        {RIGHT.map(tabButton)}
      </div>
    </nav>
  );
}
