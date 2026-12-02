import { useState } from 'react';
import { monthIdOf, todayISO } from './domain/monthId';
import type { MonthId } from './domain/types';
import { MonthNav } from './ui/components/MonthNav';
import { TabBar, type Tab } from './ui/components/TabBar';
import { MonthScreen } from './ui/screens/MonthScreen';

export default function App() {
  const [tab, setTab] = useState<Tab>('month');
  const [monthId, setMonthId] = useState<MonthId>(() => monthIdOf(todayISO()));

  return (
    <div className="app">
      <h1 className="sr-only">My Budget</h1>
      {tab === 'month' && (
        <>
          <MonthNav monthId={monthId} onChange={setMonthId} />
          <MonthScreen monthId={monthId} onAdd={() => {}} onShowExpenses={() => {}} />
        </>
      )}
      <TabBar tab={tab} onChange={setTab} />
    </div>
  );
}
