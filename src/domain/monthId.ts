import type { MonthId } from './types';

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');
const parts = (m: MonthId) => [Number(m.slice(0, 4)), Number(m.slice(5, 7))] as const;
const make = (y: number, mo: number): MonthId => `${y}-${pad(mo)}`;

export function monthIdOf(date: string | Date): MonthId {
  if (typeof date === 'string') return date.slice(0, 7);
  return make(date.getFullYear(), date.getMonth() + 1);
}

export function prevMonthId(m: MonthId): MonthId {
  const [y, mo] = parts(m);
  return mo === 1 ? make(y - 1, 12) : make(y, mo - 1);
}

export function nextMonthId(m: MonthId): MonthId {
  const [y, mo] = parts(m);
  return mo === 12 ? make(y + 1, 1) : make(y, mo + 1);
}

export function monthName(m: MonthId): string {
  return LONG[parts(m)[1] - 1];
}

export function monthLabel(m: MonthId): string {
  return `${monthName(m)} ${parts(m)[0]}`;
}

export function monthShort(m: MonthId): string {
  return monthName(m).slice(0, 3);
}

export function monthsOfYear(year: number): MonthId[] {
  return Array.from({ length: 12 }, (_, i) => make(year, i + 1));
}

export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
