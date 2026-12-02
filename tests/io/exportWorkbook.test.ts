import ExcelJS from 'exceljs';
import { beforeEach, expect, it } from 'vitest';
import { resetDb } from '../../src/db/db';
import { buildMonthWorkbook, monthFileName } from '../../src/io/exportWorkbook';
import { readAsArrayBuffer } from '../../src/io/readFile';
import { importParsed, parseBudgetWorkbook } from '../../src/io/importWorkbook';
import { makeNovemberWorkbook } from '../helpers/makeWorkbook';

beforeEach(async () => {
  await resetDb();
  await importParsed('2026-11', await parseBudgetWorkbook(await makeNovemberWorkbook()), { replace: false });
});

it('names the file like the owner does', () => {
  expect(monthFileName('2026-11')).toBe('Budget-2026-Nov.xlsx');
});

it('writes Budget, Expenses and Summary sheets that read back correctly', async () => {
  const blob = await buildMonthWorkbook('2026-11');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await readAsArrayBuffer(blob));
  expect(wb.worksheets.map((w) => w.name)).toEqual(['Budget', 'Expenses', 'Summary']);

  const summary = wb.getWorksheet('Summary')!;
  const rows = summary.getSheetValues().filter(Boolean) as unknown[][];
  const clothes = rows.find((r) => r[1] === 'Clothes')!;
  expect(clothes.slice(1, 5)).toEqual(['Clothes', 8000, 36570, -28570]);

  const expenses = wb.getWorksheet('Expenses')!;
  let formula: unknown;
  expenses.eachRow((row) => {
    const v = row.getCell(3).value as { formula?: string } | number;
    if (typeof v === 'object' && v?.formula) formula = v.formula;
  });
  expect(formula).toBe('1600+300+230');

  const budget = wb.getWorksheet('Budget')!;
  const labels: string[] = [];
  budget.eachRow((row) => labels.push(String(row.getCell(1).value)));
  expect(labels).toEqual(expect.arrayContaining(['Variable Expenses', 'Expences', 'Fixed Expenses', 'Comitments', 'Final']));
});
