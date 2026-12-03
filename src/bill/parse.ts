/**
 * Turns the text read from a Keells e-bill screenshot into items, totals and discounts.
 * Written for what on-device reading really returns: row numbers joined to codes,
 * garbled codes, quantities without their decimal point, wrapped descriptions,
 * and stray text from the points card beside the bill.
 */
export interface BillItem {
  n: number;
  code?: string;
  description: string;
  amount: number;
}

export interface ParsedBill {
  items: BillItem[];
  date?: string; // 'YYYY-MM-DD'
  billNo?: string;
  gross?: number;
  net?: number;
  itemDiscounts: { n: number; amount: number }[];
  billDiscounts: { label: string; amount: number }[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONEY = String.raw`([\d,]+\.\d{2})`;
const toNumber = (s: string) => Number(s.replace(/,/g, ''));

// "<n> <code>" or the two joined ("4110200"), description, qty, price, amount.
const ROW = new RegExp(String.raw`^\s*(\d{1,2}\s+[0-9A-Za-z]{4,6}|\d{6,8})\s+(.+?)\s+\d+(?:[.,]\d{1,3})?\s+${MONEY}\s+${MONEY}\s*$`);
const ITEM_DISCOUNT = new RegExp(String.raw`^\s*(\d{1,2})\s+\S+\s+[\d.]+%\s*Dis\S*\s*Rs:?\s*${MONEY}`, 'i');
const BILL_DISCOUNT = new RegExp(String.raw`^\s*(.*?)\s*Rs:?\s*${MONEY}\s*$`, 'i');
// A wrapped description line: short, upper-case ("900ML", "MUSHROOM"). Card text is mixed case.
const CONTINUATION = /^\s*[A-Z0-9][A-Z0-9 ()&/.-]{1,30}\s*$/;

function splitHead(head: string, previous: number): { n: number; code: string } {
  const spaced = head.split(/\s+/);
  if (spaced.length === 2) return { n: Number(spaced[0]), code: spaced[1] };
  // Joined: prefer the next row number in sequence, otherwise assume a 6-digit code.
  const expected = String(previous + 1);
  if (head.startsWith(expected) && head.length - expected.length >= 5) return { n: previous + 1, code: head.slice(expected.length) };
  return { n: Number(head.slice(0, head.length - 6)), code: head.slice(-6) };
}

export function parseBill(text: string): ParsedBill {
  const bill: ParsedBill = { items: [], itemDiscounts: [], billDiscounts: [] };
  let lastItem: BillItem | null = null;
  let inDiscounts = false;

  for (const line of text.split('\n')) {
    if (/^\s*Discounts?\s*$/i.test(line)) { inDiscounts = true; lastItem = null; continue; }
    if (/Total\s*Gross/i.test(line)) inDiscounts = false;

    const row = !inDiscounts && ROW.exec(line);
    if (row) {
      const { n, code } = splitHead(row[1], bill.items.at(-1)?.n ?? 0);
      lastItem = { n, code: /^\d{5,6}$/.test(code) ? code : undefined, description: row[2].trim(), amount: toNumber(row[4]) };
      bill.items.push(lastItem);
      continue;
    }
    if (lastItem && CONTINUATION.test(line)) {
      lastItem.description += ` ${line.trim()}`;
      lastItem = null;
      continue;
    }
    lastItem = null;

    if (inDiscounts) {
      const item = ITEM_DISCOUNT.exec(line);
      if (item) { bill.itemDiscounts.push({ n: Number(item[1]), amount: toNumber(item[2]) }); continue; }
      const wide = BILL_DISCOUNT.exec(line);
      if (wide && wide[1]) bill.billDiscounts.push({ label: wide[1].trim(), amount: toNumber(wide[2]) });
    }
  }

  const date = /Bill\s*Date\s*:?\s*(\d{1,2})\s*[-:.\s]?\s*([A-Za-z]{3})\s*[-:.\s]?\s*(\d{4})/i.exec(text);
  const month = date ? MONTHS.indexOf(date[2].toLowerCase()) : -1;
  if (date && month >= 0) bill.date = `${date[3]}-${String(month + 1).padStart(2, '0')}-${date[1].padStart(2, '0')}`;
  bill.billNo = /Bill\s*No\s*:?\s*(\d{5,})/i.exec(text)?.[1];
  const gross = new RegExp(String.raw`Total\s*Gross\s*Amount\s*:?\s*${MONEY}`, 'i').exec(text);
  const net = new RegExp(String.raw`Total\s*Net\s*Amount\s*:?\s*${MONEY}`, 'i').exec(text);
  if (gross) bill.gross = toNumber(gross[1]);
  if (net) bill.net = toNumber(net[1]);
  return bill;
}

/** Several screenshots of one long bill: items merged by number, totals from the last one showing them. */
export function mergeBills(bills: ParsedBill[]): ParsedBill {
  const items = new Map<number, BillItem>();
  const itemDiscounts = new Map<number, { n: number; amount: number }>();
  const billDiscounts = new Map<string, { label: string; amount: number }>();
  const merged: ParsedBill = { items: [], itemDiscounts: [], billDiscounts: [] };
  for (const b of bills) {
    for (const i of b.items) if (!items.has(i.n)) items.set(i.n, i);
    for (const d of b.itemDiscounts) if (!itemDiscounts.has(d.n)) itemDiscounts.set(d.n, d);
    for (const d of b.billDiscounts) billDiscounts.set(`${d.label}:${d.amount}`, d);
    merged.date ??= b.date;
    merged.billNo ??= b.billNo;
    if (b.gross !== undefined) merged.gross = b.gross;
    if (b.net !== undefined) merged.net = b.net;
  }
  merged.items = [...items.values()].sort((a, b) => a.n - b.n);
  merged.itemDiscounts = [...itemDiscounts.values()];
  merged.billDiscounts = [...billDiscounts.values()];
  return merged;
}
