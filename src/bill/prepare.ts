/**
 * Prepares a bill screenshot's pixels for text recognition (spec FR-36). Pure, so the app
 * (canvas ImageData) and Node tests (Jimp bitmaps) run exactly the same code.
 *
 * On a dark e-bill: blank out large bright panels (the Nexus points card), then turn it
 * into dark text on a light background. Always: greyscale and stronger contrast.
 * Without this, reading a real dark e-bill found 0 of 20 item lines; with it, 20 of 20.
 */
export interface Pixels {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

const lum = (d: Pixels['data'], i: number) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];

export function isDark(img: Pixels): boolean {
  let total = 0, n = 0;
  for (let i = 0; i < img.data.length; i += 4 * 16) { total += lum(img.data, i); n++; }
  return total / n < 100;
}

/** The widest run of mostly-bright columns, then the rows inside it that are filled. Painted dark. */
export function maskBrightPanels(img: Pixels): void {
  const { width: W, height: H, data } = img;
  const at = (x: number, y: number) => lum(data, (y * W + x) * 4);
  const bright: number[] = [];
  const rowsSampled = Math.ceil(H / 4);
  for (let x = 0; x < W; x += 2) {
    let n = 0;
    for (let y = 0; y < H; y += 4) if (at(x, y) > 170) n++;
    bright[x] = n / rowsSampled;
  }
  let x0 = -1, x1 = -1, start = -1, last = -100;
  for (let x = 0; x < W; x += 2) {
    if (bright[x] > 0.13) {
      if (x - last > 12) start = x;
      last = x;
      if (last - start > x1 - x0) { x0 = start; x1 = last; }
    }
  }
  if (x0 < 0 || x1 - x0 < W * 0.2) return;
  let y0 = H, y1 = -1;
  const colsSampled = Math.ceil((x1 - x0 + 1) / 4);
  for (let y = 0; y < H; y += 2) {
    let n = 0;
    for (let x = x0; x <= x1; x += 4) if (at(x, y) > 170) n++;
    if (n / colsSampled > 0.5) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (y1 < 0) return;
  const pad = 10;
  for (let y = Math.max(0, y0 - pad); y <= Math.min(H - 1, y1 + pad); y++) {
    for (let x = Math.max(0, x0 - pad); x <= Math.min(W - 1, x1 + pad); x++) {
      const i = (y * W + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 20;
    }
  }
}

export function prepareBillPixels(img: Pixels, contrast = 0.4): void {
  const dark = isDark(img);
  if (dark) maskBrightPanels(img);
  const factor = (contrast + 1) / (1 - contrast);
  const { data } = img;
  for (let i = 0; i < data.length; i += 4) {
    let v = lum(data, i);
    if (dark) v = 255 - v;
    v = Math.max(0, Math.min(255, factor * (v - 127) + 127));
    data[i] = data[i + 1] = data[i + 2] = v;
  }
}
