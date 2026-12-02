import { useCallback, useState } from 'react';
import { monthIdOf, todayISO } from './domain/monthId';
import type { Expense, MonthId } from './domain/types';
import { MonthNav } from './ui/components/MonthNav';
import { TabBar, type Tab } from './ui/components/TabBar';
import { UndoToast } from './ui/components/UndoToast';
import { AddExpenseSheet } from './ui/screens/AddExpenseSheet';
import { MonthScreen } from './ui/screens/MonthScreen';

type Sheet = { categoryId?: string; expense?: Expense } | null;
type Toast = { message: string; undo: () => Promise<void> } | null;

export default function App() {
  const [tab, setTab] = useState<Tab>('month');
  const [monthId, setMonthId] = useState<MonthId>(() => monthIdOf(todayISO()));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toast, setToast] = useState<Toast>(null);
  const clearToast = useCallback(() => setToast(null), []);

  return (
    <div className="app">
      <h1 className="sr-only">My Budget</h1>
      {tab === 'month' && (
        <>
          <MonthNav monthId={monthId} onChange={setMonthId} />
          <MonthScreen monthId={monthId} onAdd={(categoryId) => setSheet({ categoryId })} onShowExpenses={() => {}} />
        </>
      )}

      <button type="button" className="fab" onClick={() => setSheet({})}>+ Add expense</button>
      <TabBar tab={tab} onChange={setTab} />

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
