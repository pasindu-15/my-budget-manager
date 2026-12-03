import { useCallback, useEffect, useRef, useState } from 'react';
import { useMeta } from './db/hooks';
import { monthIdOf, todayISO } from './domain/monthId';
import type { Expense, MonthId } from './domain/types';
import { BackupBanner } from './ui/components/BackupBanner';
import { MonthNav } from './ui/components/MonthNav';
import { TabBar, type Tab } from './ui/components/TabBar';
import { UndoToast } from './ui/components/UndoToast';
import { AddExpenseSheet } from './ui/screens/AddExpenseSheet';
import { BillImportScreen } from './ui/screens/BillImportScreen';
import { ExpenseListScreen } from './ui/screens/ExpenseListScreen';
import { FirstLaunch } from './ui/screens/FirstLaunch';
import { ManageScreen } from './ui/screens/ManageScreen';
import { MonthScreen } from './ui/screens/MonthScreen';
import { MoreScreen } from './ui/screens/MoreScreen';
import { SummaryScreen } from './ui/screens/SummaryScreen';
import { YearScreen } from './ui/screens/YearScreen';

type Sheet = { categoryId?: string; expense?: Expense } | null;
type Toast = { message: string; undo: () => Promise<void> } | null;

export default function App() {
  const meta = useMeta();
  const [tab, setTab] = useState<Tab>('month');
  const [monthId, setMonthId] = useState<MonthId>(() => monthIdOf(todayISO()));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [showExpenses, setShowExpenses] = useState(false);
  const [year, setYear] = useState(() => Number(monthId.slice(0, 4)));
  const clearToast = useCallback(() => setToast(null), []);
  const [showMore, setShowMore] = useState(false);
  const [bill, setBill] = useState<File[] | null>(null);

  // iOS resumes Home Screen apps from memory: if we were showing the then-current
  // month and the calendar month has changed, follow it so new expenses land correctly.
  const currentMonth = useRef(monthId);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'hidden') return;
      const now = monthIdOf(todayISO());
      const was = currentMonth.current;
      if (now === was) return;
      currentMonth.current = now;
      setMonthId((shown) => (shown === was ? now : shown));
      setYear((y) => (y === Number(was.slice(0, 4)) ? Number(now.slice(0, 4)) : y));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  if (!meta) return null;
  if (!meta.onboarded) {
    return (
      <div className="app">
        <FirstLaunch onImported={(m) => { setMonthId(m); setYear(Number(m.slice(0, 4))); }} />
      </div>
    );
  }

  return (
    <div className="app">
      <div className="topbar">
        <h1 className="topbar__title">My Budget</h1>
        <button type="button" className="link-btn" onClick={() => setShowMore(true)}>⋯ Files and backup</button>
      </div>
      {tab === 'month' && showExpenses && (
        <ExpenseListScreen monthId={monthId} onBack={() => setShowExpenses(false)} onEdit={(expense) => setSheet({ expense })} />
      )}
      {tab === 'month' && !showExpenses && (
        <>
          <MonthNav monthId={monthId} onChange={setMonthId} />
          <BackupBanner onBackup={() => setShowMore(true)} />
          <MonthScreen monthId={monthId} onAdd={(categoryId) => setSheet({ categoryId })} onShowExpenses={() => setShowExpenses(true)} />
        </>
      )}
      {tab === 'manage' && <ManageScreen monthId={monthId} onChangeMonth={setMonthId} />}
      {tab === 'summary' && <SummaryScreen monthId={monthId} onChangeMonth={setMonthId} />}
      {tab === 'year' && (
        <YearScreen
          year={year}
          onChangeYear={setYear}
          onOpenMonth={(m) => { setMonthId(m); setTab('month'); }}
        />
      )}

      <TabBar tab={tab} onChange={(t) => { setTab(t); setShowExpenses(false); }} onAdd={() => setSheet({})} />

      {sheet && (
        <AddExpenseSheet
          monthId={monthId}
          categoryId={sheet.categoryId}
          expense={sheet.expense}
          onClose={() => setSheet(null)}
          onSaved={(undo, message) => {
            setSheet(null);
            setToast({ undo, message });
          }}
          onBill={(files) => { setSheet(null); setBill(files); }}
        />
      )}
      {bill && (
        <BillImportScreen
          files={bill}
          onClose={() => setBill(null)}
          onManual={() => { setBill(null); setSheet({}); }}
          onSaved={(undo, message) => {
            setBill(null);
            setToast({ undo, message });
          }}
        />
      )}
      {showMore && <MoreScreen monthId={monthId} onClose={() => setShowMore(false)} />}
      {toast && (
        <UndoToast
          message={toast.message}
          onTimeout={clearToast}
          onUndo={() => {
            void toast.undo();
            setToast(null);
          }}
        />
      )}
    </div>
  );
}
