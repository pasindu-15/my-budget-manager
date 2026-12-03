// @vitest-environment node
import Jimp from 'jimp';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseBill } from '../../src/bill/parse';
import { readBillImageNode } from '../helpers/ocrNode';

/** Draws a made-up dark Keells-style e-bill with a bright points card beside it. */
async function syntheticBill(): Promise<Jimp> {
  const img = new Jimp(1200, 640, 0x16191dff);
  const white = await Jimp.loadFont(Jimp.FONT_SANS_16_WHITE);
  const black = await Jimp.loadFont(Jimp.FONT_SANS_16_BLACK);
  const lines = [
    'Bill Date : 14-Nov-2026',
    'Bill No : 1000001',
    '#  Item  Description  Qty  Price  Amount',
    '1  935008  CHICKEN FULL BREAST  0.600  2,000.00  1,200.00',
    '2  110200  FRESH MILK PKT  1.0  450.00  450.00',
    '3  915016  TOMATOES  0.500  600.00  300.00',
    '4  951011  MULTIGRAIN BREAD  1.0  400.00  400.00',
    '5  77777  Large Polythene Bag  2.0  5.00  10.00',
    'Discounts',
    '3  915016  20.00% Dis  Rs: 60.00',
    'Total Gross Amount  2,360.00',
    'Total Net Amount  2,300.00',
  ];
  lines.forEach((text, i) => img.print(white, 30, 30 + i * 40, text));
  // The points card: a big bright panel with dark text, which must not leak into the rows.
  img.scan(700, 30, 460, 300, function (_x, _y, idx) { this.bitmap.data.fill(235, idx, idx + 3); });
  img.print(black, 730, 60, 'Hello! Points Balance 55.99');
  img.print(black, 730, 140, 'Change money Rs. 8.60');
  return img;
}

describe('reading a bill image on the device (end to end)', () => {
  it('reads every item and total from a made-up dark e-bill', async () => {
    const bill = parseBill(await readBillImageNode(await syntheticBill()));
    expect(bill.items.map((i) => i.amount)).toEqual([1200, 450, 300, 400, 10]);
    expect(bill).toMatchObject({ date: '2026-11-14', gross: 2360, net: 2300 });
    expect(bill.itemDiscounts).toEqual([{ n: 3, amount: 60 }]);
  }, 120_000);

  // The owner's real screenshots live in the git-ignored bills/ folder and are checked locally only.
  const dir = resolve(__dirname, '../../bills');
  const real = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)) : [];
  it.skipIf(real.length === 0).each(real)('reads the owner\'s bill %s so its items add up to its total', async (file) => {
    const bill = parseBill(await readBillImageNode(await Jimp.read(resolve(dir, file))));
    expect(bill.items.length).toBeGreaterThan(0);
    const sum = Math.round(bill.items.reduce((s, i) => s + i.amount, 0) * 100) / 100;
    expect(sum).toBe(bill.gross);
  }, 120_000);
});
