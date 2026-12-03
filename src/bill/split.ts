import { monthShort } from '../domain/monthId';

export interface SplitItem { n?: number; amount: number; categoryId: string }

/**
 * Spec §7.1: item discounts come off their item, bill-wide discounts are spread over all
 * items in proportion, and category totals are rounded to whole rupees so they add up to
 * the paid total exactly (largest remainders get the leftover rupees).
 */
export function splitBill(items: SplitItem[], itemDiscounts: { n: number; amount: number }[], billDiscount: number) {
  const cents = (x: number) => Math.round(x * 100);
  const after = items.map((i) => cents(i.amount) - itemDiscounts.filter((d) => d.n === i.n).reduce((s, d) => s + cents(d.amount), 0));
  const sumAfter = after.reduce((a, b) => a + b, 0);
  const spread = cents(billDiscount);

  const exact = new Map<string, number>(); // in cents, not yet rounded
  items.forEach((item, idx) => {
    const share = sumAfter > 0 ? (spread * after[idx]) / sumAfter : 0;
    exact.set(item.categoryId, (exact.get(item.categoryId) ?? 0) + after[idx] - share);
  });

  const totalCents = [...exact.values()].reduce((a, b) => a + b, 0);
  const total = Math.round(Math.round(totalCents) / 100);
  const byCategory = new Map<string, number>();
  for (const [id, c] of exact) byCategory.set(id, Math.floor(c / 100 + 1e-9));
  let leftover = total - [...byCategory.values()].reduce((a, b) => a + b, 0);
  const byRemainder = [...exact].sort((a, b) => (b[1] / 100 - Math.floor(b[1] / 100 + 1e-9)) - (a[1] / 100 - Math.floor(a[1] / 100 + 1e-9)));
  for (const [id] of byRemainder) {
    if (leftover <= 0) break;
    byCategory.set(id, byCategory.get(id)! + 1);
    leftover--;
  }
  return { byCategory, total };
}

const plain = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** "Keells 14 Nov: Chicken full breast skinless, Tomatoes" — shortened with "+ N more". */
export function billNote(date: string, names: string[], max = 120): string {
  const day = Number(date.slice(8, 10));
  let note = `Keells ${day} ${monthShort(date.slice(0, 7))}:`;
  let used = 0;
  for (const name of names) {
    const next = `${note}${used ? ',' : ''} ${plain(name.trim())}`;
    if (next.length > max && used > 0) break;
    note = next;
    used++;
  }
  return used < names.length ? `${note} + ${names.length - used} more` : note;
}
