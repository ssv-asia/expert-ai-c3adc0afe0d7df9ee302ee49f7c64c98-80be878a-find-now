// Reads printed text from a photo (brand and model names, box labels) entirely in the browser.
// Tesseract (WASM, Apache-2.0) is served from our own /ocr folder and loaded only the first time it is needed.
import { bitmapFromBlob } from './bitmap';

export type OcrLine = { text: string; confidence: number };

const BASE = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');

let workerPromise: Promise<any> | null = null;
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the text reader.'));
    document.head.appendChild(s);
  });
}

function worker(): Promise<any> {
  workerPromise ??= (async () => {
    if (!(window as any).Tesseract) await loadScript(`${BASE}/ocr/tesseract.min.js`);
    const T = (window as any).Tesseract;
    return T.createWorker('eng', 1, {
      workerPath: `${BASE}/ocr/worker.min.js`,
      corePath: `${BASE}/ocr/`,
      langPath: `${BASE}/ocr/lang/`,
      gzip: true,
      workerBlobURL: false,
    });
  })();
  workerPromise.catch(() => { workerPromise = null; });
  return workerPromise;
}

async function prepared(url: string): Promise<HTMLCanvasElement> {
  const bmp = await bitmapFromBlob(await (await fetch(url)).blob());
  // OCR is most accurate when text is roughly 20-40 px tall: cap the long side, never upscale much.
  const scale = Math.min(1600 / Math.max(bmp.width, bmp.height), 2);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d')!;
  g.filter = 'grayscale(1) contrast(1.25)';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}

/** Text lines found in the photo, each with Tesseract's confidence (0-100). */
export async function readText(url: string): Promise<OcrLine[]> {
  const [w, canvas] = await Promise.all([worker(), prepared(url)]);
  const { data } = await w.recognize(canvas, {}, { blocks: true });
  const lines: OcrLine[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs ?? []) for (const l of p.lines ?? []) {
    const text = String(l.text ?? '').replace(/\s+/g, ' ').trim();
    if (text.length >= 2) lines.push({ text, confidence: l.confidence ?? 0 });
  }
  return lines;
}

/** Start the text reader in the background so it is ready when the photo is taken. */
export function warmUpOcr() {
  worker().catch(() => {});
}
