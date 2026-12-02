import { db } from '../db/db';
import { loadMonthView } from '../db/months';
import { monthShort } from '../domain/monthId';
import type { MonthId } from '../domain/types';

export function monthFileName(m: MonthId): string {
  return `Budget-${m.slice(0, 4)}-${monthShort(m)}.xlsx`;
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Writes the month in the owner's original three-sheet layout. */
export async function buildMonthWorkbook(monthId: MonthId): Promise<Blob> {
  const view = await loadMonthView(monthId);
  if (!view) throw new Error(`No data for ${monthId}`);
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();

  const budget = wb.addWorksheet('Budget');
  budget.addRow(['Category', 'Limit']);
  budget.addRow(['Variable Expenses']);
  view.variable.forEach((l) => budget.addRow([l.name, l.limit]));
  budget.addRow([]);
  budget.addRow(['Expences', view.variableLimit]);
  budget.addRow([]);
  budget.addRow(['Fixed Expenses']);
  view.fixed.forEach((l) => budget.addRow([l.name, l.limit]));
  budget.addRow(['Comitments', view.fixedTotal]);
  budget.addRow([]);
  budget.addRow(['Final', view.totalBudget]);

  const expenses = wb.addWorksheet('Expenses');
  expenses.addRow(['Date', 'Category', 'Amount', 'Description']);
  const names = new Map((await db.categories.toArray()).map((c) => [c.id, c.name]));
  const rows = await db.expenses.where('monthId').equals(monthId).sortBy('date');
  for (const e of rows) {
    const [y, m, d] = e.date.split('-').map(Number);
    expenses.addRow([
      new Date(Date.UTC(y, m - 1, d)),
      names.get(e.categoryId) ?? '',
      e.amountExpr ? { formula: e.amountExpr, result: e.amount } : e.amount,
      e.note ?? '',
    ]);
  }
  expenses.getColumn(1).numFmt = 'yyyy-mm-dd';

  const summary = wb.addWorksheet('Summary');
  summary.addRow(['Category', 'Limit', 'Expenses', 'Remaining']);
  view.variable.forEach((l) => summary.addRow([l.name, l.limit, l.spent, l.left]));
  summary.addRow([]);
  summary.addRow(['Expences', view.variableLimit, view.variableSpent, view.variableLimit - view.variableSpent]);
  summary.addRow(['Comitments', view.fixedTotal, view.fixedTotal, 0]);
  summary.addRow([]);
  summary.addRow(['Summary', view.totalBudget, view.totalSpent, view.result]);

  for (const ws of [budget, expenses, summary]) {
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c, i) => { c.width = i === 0 ? 26 : 14; });
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}
