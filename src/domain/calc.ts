import type { Category, CategoryKind, Expense, MonthId, MonthLine } from './types';

export interface Progress { pct: number | null; over: boolean; fill: number }

export function progress(spent: number, limit: number): Progress {
  if (limit === 0) {
    const over = spent > 0;
    return { pct: null, over, fill: over ? 1 : 0 };
  }
  return { pct: Math.round((spent / limit) * 100), over: spent > limit, fill: Math.min(spent / limit, 1) };
}

export interface LineView {
  categoryId: string;
  name: string;
  kind: CategoryKind;
  limit: number;
  spent: number;
  left: number;
  progress: Progress;
  sortOrder: number;
}

export interface MonthView {
  monthId: MonthId;
  variable: LineView[];
  fixed: LineView[];
  variableLimit: number;
  variableSpent: number;
  fixedTotal: number;
  totalBudget: number;
  totalSpent: number;
  result: number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function buildMonthView(monthId: MonthId, lines: MonthLine[], categories: Category[], expenses: Expense[]): MonthView {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const spentBy = new Map<string, number>();
  for (const e of expenses) spentBy.set(e.categoryId, (spentBy.get(e.categoryId) ?? 0) + e.amount);

  const views: LineView[] = [];
  for (const line of [...lines].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const cat = byId.get(line.categoryId);
    if (!cat) continue;
    const spent = cat.kind === 'fixed' ? line.limit : spentBy.get(cat.id) ?? 0;
    views.push({
      categoryId: cat.id, name: cat.name, kind: cat.kind, limit: line.limit, spent,
      left: line.limit - spent, progress: progress(spent, line.limit), sortOrder: line.sortOrder,
    });
  }
  const variable = views.filter((v) => v.kind === 'variable');
  const fixed = views.filter((v) => v.kind === 'fixed');
  const variableLimit = sum(variable.map((v) => v.limit));
  const variableSpent = sum(variable.map((v) => v.spent));
  const fixedTotal = sum(fixed.map((v) => v.limit));
  const totalBudget = variableLimit + fixedTotal;
  const totalSpent = variableSpent + fixedTotal;
  return { monthId, variable, fixed, variableLimit, variableSpent, fixedTotal, totalBudget, totalSpent, result: totalBudget - totalSpent };
}

export interface Comparison {
  totalDelta: number;
  byCategory: { categoryId: string; name: string; delta: number }[];
}

export function compareMonths(current: MonthView, previous?: MonthView): Comparison | null {
  if (!previous) return null;
  const prev = new Map(previous.variable.map((l) => [l.categoryId, l]));
  return {
    totalDelta: current.variableSpent - previous.variableSpent,
    byCategory: current.variable
      .filter((l) => prev.has(l.categoryId))
      .map((l) => ({ categoryId: l.categoryId, name: l.name, delta: l.spent - prev.get(l.categoryId)!.spent })),
  };
}

export type ResultLabel = 'Left so far' | 'Saved' | 'Overspent';

export function resultLabel(monthId: MonthId, result: number, todayMonth: MonthId): ResultLabel {
  if (monthId >= todayMonth) return 'Left so far';
  return result >= 0 ? 'Saved' : 'Overspent';
}

export function yearSummary(months: MonthId[], views: Map<MonthId, MonthView>) {
  const rows = months.map((monthId) => ({ monthId, result: views.get(monthId)?.result ?? null }));
  return { rows, total: sum(rows.map((r) => r.result ?? 0)) };
}
