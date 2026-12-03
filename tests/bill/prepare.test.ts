import { describe, expect, it } from 'vitest';
import { isDark, maskBrightPanels, prepareBillPixels, type Pixels } from '../../src/bill/prepare';

/** A W×H image filled with one grey, with an optional bright rectangle. */
function image(W: number, H: number, fill: number, panel?: { x: number; y: number; w: number; h: number; v: number }): Pixels {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inPanel = panel && x >= panel.x && x < panel.x + panel.w && y >= panel.y && y < panel.y + panel.h;
    const v = inPanel ? panel!.v : fill;
    const i = (y * W + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  return { data, width: W, height: H };
}
const px = (img: Pixels, x: number, y: number) => img.data[(y * img.width + x) * 4];

describe('prepareBillPixels', () => {
  it('turns a dark bill into dark-on-light', () => {
    const img = image(100, 100, 20);
    expect(isDark(img)).toBe(true);
    prepareBillPixels(img);
    expect(px(img, 50, 50)).toBeGreaterThan(200);
  });

  it('leaves a light bill light (no inverting, no panel masking)', () => {
    const img = image(100, 100, 240);
    expect(isDark(img)).toBe(false);
    prepareBillPixels(img);
    expect(px(img, 50, 50)).toBeGreaterThan(200);
  });

  it('blanks out a large bright card beside a dark bill', () => {
    const img = image(200, 300, 20, { x: 110, y: 20, w: 80, h: 100, v: 240 });
    maskBrightPanels(img);
    expect(px(img, 150, 60)).toBe(20);   // card painted dark
    expect(px(img, 50, 60)).toBe(20);    // bill area untouched
  });

  it('ignores a small bright spot', () => {
    const img = image(200, 300, 20, { x: 10, y: 10, w: 20, h: 20, v: 240 });
    maskBrightPanels(img);
    expect(px(img, 15, 15)).toBe(240);
  });
});
