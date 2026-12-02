import ExcelJS from 'exceljs';
import { FIXED, VARIABLE } from './oracle';

/**
 * Builds a workbook in the exact layout of the owner's Budget-YYYY-Mon.xlsx,
 * using the spec §7 oracle figures (no real file needed).
 */
export async function makeNovemberWorkbook(opts: { extraExpense?: { category: string; amount: number } } = {}): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const budget = wb.addWorksheet('Budget');
  budget.addRow(['Category', 'Limit']);
  budget.addRow(['Variable Expenses']);
  const varStart = 3;
  VARIABLE.forEach(([name, limit]) => budget.addRow([name === 'Credit Card installments' ? `${name} ` : name, limit]));
  const varEnd = varStart + VARIABLE.length - 1;
  budget.addRow([]);
  budget.addRow([]);
  const expRow = budget.addRow(['Expences', { formula: `SUM(B${varStart}:B${varEnd})`, result: 361000 }]);
  budget.addRow([]);
  budget.addRow(['Fixed Expenses']);
  const fixStart = expRow.number + 3;
  FIXED.forEach(([name, limit]) => budget.addRow([name, limit]));
  const comRow = budget.addRow(['Comitments', { formula: `SUM(B${fixStart}:B${fixStart + FIXED.length - 1})`, result: 405000 }]);
  budget.addRow([]);
  budget.addRow(['Final', { formula: `B${expRow.number}+B${comRow.number}`, result: 766000 }]);

  const ex = wb.addWorksheet('Expenses');
  ex.addRow(['Date', 'Category', 'Amount', 'Description']);
  VARIABLE.forEach(([name, , spent]) => {
    const cat = name === 'Credit Card installments' ? `${name} ` : name;
    if (name === 'Other') {
      // 2130 written as an Excel sum, the rest as a plain number
      ex.addRow([null, cat, { formula: '1600+300+230', result: 2130 }]);
      ex.addRow([null, cat, spent - 2130, 'Dinner']);
    } else {
      const half = Math.floor(spent / 2);
      ex.addRow([null, cat, half]);
      ex.addRow([null, cat, spent - half]);
    }
  });
  if (opts.extraExpense) ex.addRow([null, opts.extraExpense.category, opts.extraExpense.amount]);

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}
