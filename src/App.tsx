import { useCallback, useState } from 'react';
import { monthIdOf, todayISO } from './domain/monthId';
import type { Expense, MonthId } from './domain/types';
import { MonthNav } from './ui/components/MonthNav';
import { TabBar, type Tab } from './ui/components/TabBar';
import { UndoToast } from './ui/components/UndoToast';
import { AddExpenseSheet } from './ui/screens/AddExpenseSheet';
import { ExpenseListScreen } from './ui/screens/ExpenseListScreen';
import { ManageScreen } from './ui/screens/ManageScreen';
import { MonthScreen } from './ui/screens/MonthScreen';
import { SummaryScreen } from './ui/screens/SummaryScreen';
import { YearScreen } from './ui/screens/YearScreen';

type Sheet = { categoryId?: string; expense?: Expense } | null;
type Toast = { message: string; undo: () => Promise<void> } | null;

export default function App() {
  const [tab, setTab] = useState<Tab>('month');
  const [monthId, setMonthId] = useState<MonthId>(() => monthIdOf(todayISO()));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [showExpenses, setShowExpenses] = useState(false);
  const [year, setYear] = useState(() => Number(monthId.slice(0, 4)));
  const clearToast = useCallback(() => setToast(null), []);

  return (
    <div className="app">
      <h1 className="sr-only">My Budget</h1>
      {tab === 'month' && showExpenses && (
        <ExpenseListScreen monthId={monthId} onBack={() => setShowExpenses(false)} onEdit={(expense) => setSheet({ expense })} />
      )}
      {tab === 'month' && !showExpenses && (
        <>
          <MonthNav monthId={monthId} onChange={setMonthId} />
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

      <button type="button" className="fab" onClick={() => setSheet({})}>+ Add expense</button>
      <TabBar tab={tab} onChange={(t) => { setTab(t); setShowExpenses(false); }} />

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
        />
      )}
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
