import { db, getMeta } from '../db/db';
import { monthHasData } from '../db/months';
import { evaluateExpression } from '../domain/expression';
import type { Category, Expense, MonthId, MonthLine } from '../domain/types';

export interface ParsedWorkbook {
  variable: { name: string; limit: number }[];
  fixed: { name: string; limit: number }[];
  expenses: { categoryName: string; amount: number; amountExpr?: string; note?: string; date?: string }[];
  warnings: string[];
}

export class MonthHasDataError extends Error {
  constructor(public monthId: MonthId) { super(`${monthId} already has data`); this.name = 'MonthHasDataError'; }
}

type CellValue = unknown;

function text(v: CellValue): string {
  if (v == null) return '';
  if (typeof v === 'object' && 'richText' in (v as object)) {
    return (v as { richText: { text: string }[] }).richText.map((r) => r.text).join('').trim();
  }
  if (typeof v === 'object' && 'result' in (v as object)) return text((v as { result: unknown }).result);
  return String(v).trim();
}

const isFormula = (v: CellValue) => typeof v === 'object' && v !== null && ('formula' in v || 'sharedFormula' in v);

/** Returns the amount and, for a formula cell, its expression. */
function amountOf(v: CellValue): { amount: number; amountExpr?: string } | null {
  if (typeof v === 'number') return { amount: Math.round(v) };
  if (isFormula(v)) {
    const f = v as { formula?: string; sharedFormula?: string; result?: unknown };
    const expr = (f.formula ?? f.sharedFormula ?? '').replace(/^=/, '');
    if (typeof f.result === 'number') return { amount: Math.round(f.result), amountExpr: expr };
    const r = evaluateExpression(expr);
    return r.ok ? { amount: r.value, amountExpr: expr } : null;
  }
  if (typeof v === 'string' && v.trim()) {
    const r = evaluateExpression(v);
    return r.ok ? { amount: r.value } : null;
  }
  return null;
}

/** Excel stores dates without a zone; ExcelJS hands them back as UTC midnight. */
function dateOf(v: CellValue): string | undefined {
  if (!(v instanceof Date) || Number.isNaN(v.getTime())) return undefined;
  return v.toISOString().slice(0, 10);
}

export async function parseBudgetWorkbook(data: ArrayBuffer): Promise<ParsedWorkbook> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const warnings: string[] = [];

  const budget = wb.getWorksheet('Budget');
  const expensesSheet = wb.getWorksheet('Expenses');
  if (!budget || !expensesSheet) throw new Error('This file needs "Budget" and "Expenses" sheets.');

  const variable: ParsedWorkbook['variable'] = [];
  const fixed: ParsedWorkbook['fixed'] = [];
  let section: typeof variable | null = null;
  for (let r = 1; r <= budget.rowCount; r++) {
    const a = budget.getRow(r).getCell(1).value;
    const b = budget.getRow(r).getCell(2).value;
    const name = text(a);
    if (/^variable expenses$/i.test(name)) { section = variable; continue; }
    if (/^fixed expenses$/i.test(name)) { section = fixed; continue; }
    if (!section) continue;
    if (!name || isFormula(b) || typeof b !== 'number') { section = null; continue; }
    section.push({ name, limit: Math.round(b) });
  }

  const expenses: ParsedWorkbook['expenses'] = [];
  for (let r = 2; r <= expensesSheet.rowCount; r++) {
    const row = expensesSheet.getRow(r);
    const categoryName = text(row.getCell(2).value);
    if (!categoryName) continue;
    const amount = amountOf(row.getCell(3).value);
    if (!amount || amount.amount <= 0) {
      warnings.push(`Skipped row ${r}: amount isn't a number more than 0`);
      continue;
    }
    const note = text(row.getCell(4).value) || undefined;
    expenses.push({ categoryName, ...amount, note, date: dateOf(row.getCell(1).value) });
  }
  return { variable, fixed, expenses, warnings };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function monthIdFromFilename(filename: string): MonthId | null {
  const m = /(\d{4})-([a-z]{3})/i.exec(filename);
  if (!m) return null;
  const i = MONTHS.indexOf(m[2].toLowerCase());
  return i < 0 ? null : `${m[1]}-${String(i + 1).padStart(2, '0')}`;
}

const norm = (s: string) => s.trim().toLowerCase();

export async function importParsed(
  monthId: MonthId,
  parsed: ParsedWorkbook,
  opts: { replace: boolean },
): Promise<{ expenseCount: number; warnings: string[] }> {
  if (!opts.replace && (await monthHasData(monthId))) throw new MonthHasDataError(monthId);
  await getMeta();
  const warnings = [...parsed.warnings];

  await db.transaction('rw', [db.categories, db.months, db.monthLines, db.expenses, db.meta], async () => {
    if (opts.replace) {
      await db.monthLines.where('monthId').equals(monthId).delete();
      await db.expenses.where('monthId').equals(monthId).delete();
    }
    await db.months.put({ id: monthId, createdAt: Date.now() });

    // Reuse a category with the same name if it is still live for this month.
    const byName = new Map<string, Category>();
    for (const c of await db.categories.toArray()) {
      if (!c.archivedFrom || c.archivedFrom > monthId) byName.set(norm(c.name), c);
    }
    const lines: MonthLine[] = [];
    const byKind = new Map<string, Category['kind']>();
    const lineFor = async (name: string, kind: Category['kind'], limit: number) => {
      let cat = byName.get(norm(name));
      if (!cat) {
        cat = { id: crypto.randomUUID(), name: name.trim(), kind };
        await db.categories.add(cat);
        byName.set(norm(name), cat);
      }
      const sortOrder = lines.filter((l) => byKind.get(l.categoryId) === kind).length;
      byKind.set(cat.id, kind);
      lines.push({ id: `${monthId}:${cat.id}`, monthId, categoryId: cat.id, limit, sortOrder });
      return cat;
    };
    for (const v of parsed.variable) await lineFor(v.name, 'variable', v.limit);
    for (const f of parsed.fixed) await lineFor(f.name, 'fixed', f.limit);

    const inMonth = new Set(lines.map((l) => l.categoryId));
    const now = Date.now();
    const expenses: Expense[] = [];
    for (const e of parsed.expenses) {
      let cat = byName.get(norm(e.categoryName));
      if (!cat || !inMonth.has(cat.id)) {
        cat = await lineFor(e.categoryName, 'variable', 0);
        inMonth.add(cat.id);
        warnings.push(`Added category "${cat.name}" with limit 0`);
      }
      let date = e.date ?? `${monthId}-01`;
      if (!date.startsWith(monthId)) {
        warnings.push(`Moved an expense dated ${date} to ${monthId}-01`);
        date = `${monthId}-01`;
      }
      expenses.push({
        id: crypto.randomUUID(), monthId, date, categoryId: cat.id, amount: e.amount,
        amountExpr: e.amountExpr, note: e.note, createdAt: now, updatedAt: now,
      });
    }
    await db.monthLines.bulkPut(lines);
    await db.expenses.bulkAdd(expenses);
    const meta = (await db.meta.get('meta'))!;
    await db.meta.put({ ...meta, onboarded: true });
  });
  return { expenseCount: parsed.expenses.length, warnings };
}
