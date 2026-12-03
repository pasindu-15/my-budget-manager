import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveBill } from '../../src/db/bills';
import { db, resetDb } from '../../src/db/db';
import { parseBill } from '../../src/bill/parse';
import { BillImportScreen } from '../../src/ui/screens/BillImportScreen';
import { BILL_TEXT } from '../fixtures/billText';
import { catId, seedOracle } from '../helpers/seed';

vi.mock('../../src/bill/read', () => ({
  readBillImages: vi.fn(),
  ReadCancelled: class ReadCancelled extends Error {},
}));
const { readBillImages } = await import('../../src/bill/read');
const read = vi.mocked(readBillImages);

const REF = 'keells:1000001:2026-11-14';
const file = new File(['x'], 'bill.png', { type: 'image/png' });

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
  read.mockReset();
  read.mockResolvedValue(parseBill(BILL_TEXT));
});

function open(props: Partial<Parameters<typeof BillImportScreen>[0]> = {}) {
  const onSaved = vi.fn();
  const onManual = vi.fn();
  render(<BillImportScreen files={[file]} onClose={() => {}} onManual={onManual} onSaved={onSaved} {...props} />);
  return { onSaved, onManual };
}
const select = (name: string) => screen.getByRole('combobox', { name: `Category for ${name}` }) as HTMLSelectElement;
const selectedName = (name: string) => select(name).selectedOptions[0]?.textContent;

describe('BillImportScreen', () => {
  it('reads the bill and suggests a category for each item', async () => {
    open();
    expect(await screen.findByText('Items add up to the bill total ✓')).toBeInTheDocument();
    expect(selectedName('CHICKEN FULL BREAST SKINLESS')).toBe('Fish/Meat/Eggs');
    expect(selectedName('HIGHLAND FULL CREAM UHT MILK PKT 900ML')).toBe('Dairy Products');
    expect(selectedName('TOMATOES')).toBe('Vegetables');
    expect(selectedName('MALIBAN CREAM CRACKER BUDDY')).toBe('Groceries');
    expect(selectedName('Large Polythene Bag')).toBe('Other');
    expect(screen.getByText('You paid 2,115')).toBeInTheDocument();
  });

  it('saves one expense per category that add up to what was paid, with one Undo', async () => {
    const { onSaved } = open();
    await userEvent.click(await screen.findByRole('button', { name: 'Save 5 expenses' }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = await db.expenses.where('billRef').equals(REF).toArray();
    const by = Object.fromEntries(saved.map((e) => [e.categoryId, e.amount]));
    expect(by).toEqual({
      [catId('Fish/Meat/Eggs')]: 1103, [catId('Dairy Products')]: 414, [catId('Vegetables')]: 221,
      [catId('Groceries')]: 368, [catId('Other')]: 9,
    });
    expect(saved.every((e) => e.date === '2026-11-14')).toBe(true);
    expect(saved.find((e) => e.categoryId === catId('Vegetables'))!.note).toBe('Keells 14 Nov: Tomatoes');
    expect(onSaved.mock.calls[0][1]).toBe('Saved 5 expenses from your Keells bill');
    await onSaved.mock.calls[0][0]();
    expect(await db.expenses.where('billRef').equals(REF).count()).toBe(0);
  });

  it('remembers a category the owner changed', async () => {
    const { onSaved } = open();
    await screen.findByText('Items add up to the bill total ✓');
    await userEvent.selectOptions(select('Large Polythene Bag'), catId('Groceries'));
    await userEvent.click(screen.getByRole('button', { name: 'Save 4 expenses' }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await db.itemRules.get('code:77777')).toMatchObject({ categoryId: catId('Groceries'), label: 'Large Polythene Bag' });
    expect(await db.itemRules.count()).toBe(1);
  });

  it('makes the owner pick a category for an item it does not know', async () => {
    read.mockResolvedValue(parseBill(BILL_TEXT.replace('MALIBAN CREAM CRACKER BUDDY', 'MYSTERY THING')));
    open();
    await screen.findByText('Items add up to the bill total ✓');
    expect(select('MYSTERY THING').value).toBe('');
    expect(screen.getByText('Pick a category for 1 item')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save/ })).toBeDisabled();
    await userEvent.selectOptions(select('MYSTERY THING'), catId('Groceries'));
    expect(screen.getByRole('button', { name: 'Save 5 expenses' })).toBeEnabled();
  });

  it('warns when the items do not add up to the bill, and asks before saving', async () => {
    const { onSaved } = open();
    await screen.findByText('Items add up to the bill total ✓');
    await userEvent.click(screen.getByRole('button', { name: 'Remove CHICKEN FULL BREAST SKINLESS' }));
    expect(screen.getByText('Items add up to 1,160.00 but the bill says 2,360.00. Check the amounts or add a missing item.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save 4 expenses' }));
    expect(onSaved).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('lets the owner fix an amount and add a missing item', async () => {
    open();
    await screen.findByText('Items add up to the bill total ✓');
    const amount = screen.getByRole('textbox', { name: 'Amount for TOMATOES' });
    await userEvent.clear(amount);
    await userEvent.type(amount, '200');
    expect(screen.getByText(/Items add up to 2,260.00 but the bill says 2,360.00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '+ Add a missing item' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Name of new item' }), 'Rice');
    await userEvent.type(screen.getByRole('textbox', { name: 'Amount for new item' }), '100');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Category for new item' }), catId('Groceries'));
    expect(screen.getByText('Items add up to the bill total ✓')).toBeInTheDocument();
  });

  it('warns when the same bill was added before', async () => {
    await saveBill({ date: '2026-11-14', billRef: REF, groups: [{ categoryId: catId('Other'), amount: 9, note: 'x' }], rules: [] });
    open();
    expect(await screen.findByText('This bill was already added on 14 Nov.')).toBeInTheDocument();
  });

  it('shows the discounts it applied', async () => {
    open();
    const discounts = await screen.findByRole('list', { name: 'Discounts' });
    expect(within(discounts).getByText('TOMATOES')).toBeInTheDocument();
    expect(within(discounts).getByText('−60.00')).toBeInTheDocument();
    expect(within(discounts).getByText('NTB | 25% off on Fresh')).toBeInTheDocument();
  });

  it('says so when it cannot read any items, and offers to add by hand', async () => {
    read.mockResolvedValue(parseBill('just a photo of a cat'));
    const { onManual } = open();
    expect(await screen.findByText("Couldn't read the items in this image. Try a sharper screenshot of the whole bill.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add by hand' }));
    expect(onManual).toHaveBeenCalled();
  });
});
