import Jimp from 'jimp';
import { resolve } from 'node:path';
import { createWorker } from 'tesseract.js';
import { prepareBillPixels } from '../../src/bill/prepare';

/** Reads a bill image in Node exactly as the app does: 2× scale, prepareBillPixels, then Tesseract. */
export async function readBillImageNode(img: Jimp): Promise<string> {
  img.scale(2, Jimp.RESIZE_BICUBIC);
  prepareBillPixels(img.bitmap as unknown as { data: Uint8Array; width: number; height: number });
  const worker = await createWorker('eng', 1, {
    langPath: resolve(__dirname, '../../node_modules/@tesseract.js-data/eng/4.0.0_best_int'),
    gzip: true,
    cacheMethod: 'none',
  });
  try {
    const { data } = await worker.recognize(await img.getBufferAsync(Jimp.MIME_PNG));
    return data.text;
  } finally {
    await worker.terminate();
  }
}
