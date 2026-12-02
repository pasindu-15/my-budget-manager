import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { db, resetDb, updateMeta } from '../../src/db/db';
import { deleteCategory } from '../../src/db/categories';
import { addExpense, updateExpense } from '../../src/db/expenses';
import { ensureMonth, previewMonthView } from '../../src/db/months';
import { CategoryNotInMonthError } from '../../src/db/errors';
import { createBackup } from '../../src/io/backup';
import { shareOrDownload } from '../../src/io/share';
import { FirstLaunch } from '../../src/ui/screens/FirstLaunch';
import { MonthScreen } from '../../src/ui/screens/MonthScreen';
import { MoreScreen } from '../../src/ui/screens/MoreScreen';
import { makeNovemberWorkbook } from '../helpers/makeWorkbook';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Critical 1: viewing a month never creates it', () => {
  it('previews an uncreated month from the nearest month without saving it', async () => {
    await seedOracle('2026-11');
    const preview = (await previewMonthView('2026-10'))!;
    expect(preview.variableLimit).toBe(361000);
    expect(preview.variableSpent).toBe(0);
    expect(await db.months.get('2026-10')).toBeUndefined();
  });

  it('shows an uncreated month on the Month screen without saving it', async () => {
    await seedOracle('2026-11');
    render(<MonthScreen monthId="2026-10" onAdd={() => {}} onShowExpenses={() => {}} />);
    expect(await screen.findByText('361,000')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(await db.months.get('2026-10')).toBeUndefined();
  });

  it('does not create the target month when an edit is blocked', async () => {
    await seedOracle('2026-11');
    await ensureMonth('2026-12');
    const id = await addExpense({ date: '2026-12-10', categoryId: catId('Clothes'), amount: 700 });
    await deleteCategory('2026-12', catId('Clothes'));
    await expect(updateExpense(id, { date: '2027-03-03', categoryId: catId('Clothes'), amount: 700 })).rejects.toBeInstanceOf(CategoryNotInMonthError);
    expect(await db.months.get('2027-03')).toBeUndefined();
  });
});

describe('Important 1: month rollover while the app stays open', () => {
  it('moves to the new current month when the app comes back', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 30, 22, 0));
    await seedOracle('2026-11');
    await updateMeta({ onboarded: true });
    render(<App />);
    expect(await screen.findByText('November 2026')).toBeInTheDocument();
    vi.setSystemTime(new Date(2026, 11, 2, 8, 0));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByText('December 2026')).toBeInTheDocument();
  });
});

describe('Important 2: sharing on iPhone', () => {
  it('falls back to a download when the share sheet is not allowed', async () => {
    const err = Object.assign(new Error('not allowed'), { name: 'NotAllowedError' });
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share: () => Promise.reject(err) });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    expect(await shareOrDownload(new Blob(['x']), 'a.json')).toBe('downloaded');
    expect(click).toHaveBeenCalled();
  });

  it('prepares the export first, then shares it from its own tap', async () => {
    await seedOracle('2026-11');
    render(<MoreScreen monthId="2026-11" onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Export November 2026 (.xlsx)' }));
    expect(await screen.findByRole('button', { name: 'Share Budget-2026-Nov.xlsx' })).toBeInTheDocument();
  });
});

describe('Important 3: More-menu import asks which month', () => {
  it('lets the owner pick the month before importing a file without one in its name', async () => {
    await seedOracle('2026-11');
    render(<MoreScreen monthId="2026-11" onClose={() => {}} />);
    const file = new File([await makeNovemberWorkbook()], 'Budget October.xlsx');
    await userEvent.upload(screen.getByLabelText('Import Excel file'), file);
    const picker = await screen.findByLabelText('Import into which month?');
    expect(picker).toHaveValue('2026-11');
    fireEvent.change(picker, { target: { value: '2026-10' } });
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByText(/Imported 28 expenses into October 2026/)).toBeInTheDocument();
    expect(await db.expenses.where('monthId').equals('2026-11').count()).toBe(14);
  });
});

describe('Important 4: restore from the first-launch screen', () => {
  it('restores a backup on a fresh phone', async () => {
    await seedOracle('2026-11');
    const backup = await createBackup();
    await resetDb();
    render(<FirstLaunch />);
    await userEvent.upload(screen.getByLabelText('Restore from backup'), new File([JSON.stringify(backup)], 'b.json'));
    expect(await screen.findByText('Backup restored.')).toBeInTheDocument();
    expect(await db.expenses.count()).toBe(14);
    expect((await db.meta.get('meta'))!.onboarded).toBe(true);
  });
});
