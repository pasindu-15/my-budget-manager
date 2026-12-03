import { mergeBills, parseBill, type ParsedBill } from './parse';
import { prepareBillPixels } from './prepare';

/** Where the build puts the reading engine and English data (see ocrAssets in vite.config.ts). */
const OCR_BASE = `${import.meta.env.BASE_URL}ocr/`;
const MAX_SIDE = 4000; // keep canvases within iOS Safari's memory limits

/** Draws the screenshot at 2× (capped) and prepares its pixels for reading. */
async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(2, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  prepareBillPixels(pixels);
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export class ReadCancelled extends Error {
  constructor() { super('Cancelled'); this.name = 'ReadCancelled'; }
}

/**
 * Reads one or more screenshots of a bill on the phone (spec FR-36). Nothing is uploaded.
 * The engine (~8 MB) is fetched from this site the first time, then cached for offline use.
 */
export async function readBillImages(files: File[], onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<ParsedBill> {
  const { createWorker } = await import('tesseract.js');
  let current = 0;
  const worker = await createWorker('eng', 1, {
    workerPath: `${OCR_BASE}worker.min.js`,
    corePath: OCR_BASE,
    langPath: OCR_BASE,
    gzip: true,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress((current + m.progress) / files.length);
    },
  });
  const cancel = () => void worker.terminate();
  signal?.addEventListener('abort', cancel);
  try {
    const bills: ParsedBill[] = [];
    for (current = 0; current < files.length; current++) {
      if (signal?.aborted) throw new ReadCancelled();
      const { data } = await worker.recognize(await prepareImage(files[current]));
      bills.push(parseBill(data.text));
    }
    if (signal?.aborted) throw new ReadCancelled();
    return mergeBills(bills);
  } catch (e) {
    if (signal?.aborted) throw new ReadCancelled();
    throw e;
  } finally {
    signal?.removeEventListener('abort', cancel);
    if (!signal?.aborted) await worker.terminate();
  }
}
