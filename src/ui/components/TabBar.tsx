export type Tab = 'month' | 'summary' | 'year' | 'manage';

const TABS: { id: Tab; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'summary', label: 'Summary' },
  { id: 'year', label: 'Year' },
  { id: 'manage', label: 'Manage' },
];

export function TabBar({ tab, onChange }: { tab: Tab; onChange(t: Tab): void }) {
  return (
    <nav className="tabbar" aria-label="Sections">
      <div className="tabbar__inner">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => onChange(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
