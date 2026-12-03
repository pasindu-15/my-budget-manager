import { beforeEach, describe, expect, it } from 'vitest';
import { db, getMeta, resetDb, updateMeta } from '../../src/db/db';
import { DEFAULT_CATEGORIES } from '../../src/db/defaults';
import { ensureMonth, loadMonthView, monthHasData, seedDefaults } from '../../src/db/months';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(() => resetDb());

const linesOf = (m: string) => db.monthLines.where('monthId').equals(m).sortBy('sortOrder');

describe('ensureMonth', () => {
  it('starts an empty database from the default names with zero limits', async () => {
    await ensureMonth('2026-11');
    const lines = await linesOf('2026-11');
    expect(lines).toHaveLength(17);
    expect(lines.every((l) => l.limit === 0)).toBe(true);
    const view = (await loadMonthView('2026-11'))!;
    expect(view.variable.map((l) => l.name)).toEqual(
      DEFAULT_CATEGORIES.filter((c) => c.kind === 'variable').map((c) => c.name),
    );
  });

  it('copies the previous month limits into a new month', async () => {
    await seedOracle('2026-11');
    await db.monthLines.update(`2026-11:${catId('Groceries')}`, { limit: 40000 });
    await ensureMonth('2026-12');
    expect((await db.monthLines.get(`2026-12:${catId('Groceries')}`))!.limit).toBe(40000);
  });

  it('leaves out categories archived from the new month', async () => {
    await seedOracle('2026-11');
    await db.categories.update(catId('Lease'), { archivedFrom: '2026-12' });
    await ensureMonth('2026-12');
    expect(await db.monthLines.get(`2026-12:${catId('Lease')}`)).toBeUndefined();
    expect(await db.monthLines.get(`2026-11:${catId('Lease')}`)).toBeDefined();
  });

  it('copies from the nearest later month when no earlier month exists', async () => {
    await seedOracle('2026-11');
    await ensureMonth('2026-10');
    const view = (await loadMonthView('2026-10'))!;
    expect(view.variableLimit).toBe(244000);
    expect(view.variableSpent).toBe(0);
  });

  it('does nothing for a month that already exists', async () => {
    await ensureMonth('2026-11');
    await ensureMonth('2026-11');
    expect(await linesOf('2026-11')).toHaveLength(17);
  });
});

describe('loadMonthView', () => {
  it('does not create a missing month', async () => {
    expect(await loadMonthView('2030-01')).toBeUndefined();
    expect(await db.months.count()).toBe(0);
  });
  it('builds the oracle view', async () => {
    await seedOracle();
    expect((await loadMonthView('2026-11'))!.result).toBe(24525);
  });
});

describe('monthHasData / seedDefaults / meta', () => {
  it('reports data only once a month has lines', async () => {
    expect(await monthHasData('2026-11')).toBe(false);
    await seedDefaults('2026-11');
    expect(await monthHasData('2026-11')).toBe(true);
  });
  it('creates meta on first read and updates it', async () => {
    expect(await getMeta()).toMatchObject({ key: 'meta', schemaVersion: 1, onboarded: false });
    await updateMeta({ onboarded: true });
    expect((await getMeta()).onboarded).toBe(true);
  });
});
