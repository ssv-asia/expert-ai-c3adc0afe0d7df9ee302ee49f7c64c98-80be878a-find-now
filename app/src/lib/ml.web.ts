// On-device models for the web build. Everything runs in the browser; nothing is uploaded.
//   - Name suggestions: MobileNetV2 (int8, 3.7 MB), the 1000 everyday ImageNet categories.
//   - Cut-outs: U²-Net small (4.6 MB), which separates the main object from the background.
// Runtime: onnxruntime-web (WASM, ~11 MB), loaded from our own /ort folder, and only when first needed.
import { idbGet } from './idb';
import { bitmapFromBlob } from './bitmap';
import { saveBlobPhoto } from './photos';

export const localMlSupported = typeof WebAssembly !== 'undefined' && typeof createImageBitmap !== 'undefined';

const BASE = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');

let ortPromise: Promise<any> | null = null;
function loadOrt(): Promise<any> {
  ortPromise ??= new Promise((resolve, reject) => {
    if ((window as any).ort) return resolve((window as any).ort);
    const s = document.createElement('script');
    s.src = `${BASE}/ort/ort.wasm.min.js`;
    s.onload = () => {
      const ort = (window as any).ort;
      ort.env.wasm.wasmPaths = `${BASE}/ort/`;
      ort.env.wasm.numThreads = 1; // multi-threading needs cross-origin isolation, which static hosting cannot provide
      ort.env.wasm.proxy = false;
      resolve(ort);
    };
    s.onerror = () => {
      ortPromise = null;
      reject(new Error('Could not load the on-device engine. Check your connection and try again.'));
    };
    document.head.appendChild(s);
  });
  return ortPromise;
}

const sessions = new Map<string, Promise<any>>();
function session(file: string): Promise<any> {
  let p = sessions.get(file);
  if (!p) {
    p = loadOrt().then((ort) => ort.InferenceSession.create(`${BASE}/models/${file}`, { executionProviders: ['wasm'] }));
    p.catch(() => sessions.delete(file));
    sessions.set(file, p);
  }
  return p;
}

// One run at a time per model: onnxruntime-web cannot run the same session twice at once.
const queues = new Map<string, Promise<unknown>>();
function runLocked(file: string, sess: any, feeds: Record<string, unknown>): Promise<any> {
  const prev = queues.get(file) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(() => sess.run(feeds));
  queues.set(file, next.catch(() => {}));
  return next;
}

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

async function bitmapFrom(url: string): Promise<ImageBitmap> {
  const blob = await (await fetch(url)).blob();
  return bitmapFromBlob(blob);
}

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** HWC RGBA pixels -> normalised NCHW float tensor data. */
function toNchw(data: Uint8ClampedArray, size: number, divideByMax: boolean): Float32Array {
  const out = new Float32Array(3 * size * size);
  let max = 1;
  if (divideByMax) {
    max = 0;
    for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) max = Math.max(max, data[i * 4 + c]);
    max = max || 1;
  }
  const plane = size * size;
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) {
      const v = divideByMax ? data[i * 4 + c] / max : data[i * 4 + c] / 255;
      out[c * plane + i] = (v - MEAN[c]) / STD[c];
    }
  }
  return out;
}

let labelsPromise: Promise<string[]> | null = null;
function labels(): Promise<string[]> {
  labelsPromise ??= fetch(`${BASE}/models/synset.txt`)
    .then((r) => r.text())
    .then((t) => t.split('\n').filter(Boolean).map((l) => l.replace(/^n\d+\s+/, '')));
  return labelsPromise;
}

function tidyLabel(raw: string): string {
  const first = raw.split(',')[0].trim();
  return first.charAt(0).toUpperCase() + first.slice(1);
}

export type Guess = { name: string; label: string; p: number };

/** The model's top guesses for the picture (raw ImageNet label text kept for kind detection). */
export async function classifyTopK(url: string, k = 5): Promise<Guess[]> {
  const [ort, sess, names, bmp] = await Promise.all([loadOrt(), session('mobilenetv2-12-int8.onnx'), labels(), bitmapFrom(url)]);
  const size = 224;
  const side = Math.min(bmp.width, bmp.height);
  const c = canvasOf(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close?.();
  const input = new ort.Tensor('float32', toNchw(ctx.getImageData(0, 0, size, size).data, size, false), [1, 3, size, size]);
  const out = await runLocked('mobilenetv2-12-int8.onnx', sess, { [sess.inputNames[0]]: input });
  const logits = out[sess.outputNames[0]].data as Float32Array;
  let maxLogit = -Infinity;
  for (let i = 0; i < logits.length; i++) maxLogit = Math.max(maxLogit, logits[i]);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) sum += Math.exp(logits[i] - maxLogit);
  return Array.from(logits, (v, i) => ({ i, p: Math.exp(v - maxLogit) / sum }))
    .sort((x, y) => y.p - x.p)
    .slice(0, k)
    .map(({ i, p }) => ({ name: tidyLabel(names[i] ?? ''), label: (names[i] ?? '').toLowerCase(), p }));
}

/** Best everyday-object name for the picture, or null if the model is not confident. */
export async function classifyLocal(url: string): Promise<{ name: string; confidence: number } | null> {
  const [top] = await classifyTopK(url, 1);
  if (!top || top.p < 0.12 || !top.name) return null;
  return { name: top.name, confidence: top.p };
}

export type Blob2 = { x: number; y: number; w: number; h: number; area: number };

/**
 * Where the distinct objects are. Runs the cut-out model, thresholds its mask and groups connected pixels.
 * Boxes are fractions of the picture (0-1). `coverage` is how much of the picture the objects fill.
 */
export async function findObjects(url: string, threshold = 0.3): Promise<{ blobs: Blob2[]; coverage: number }> {
  const [ort, sess, bmp] = await Promise.all([loadOrt(), session('u2netp.onnx'), bitmapFrom(url)]);
  const S = 320;
  const c = canvasOf(S, S);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, S, S);
  bmp.close?.();
  const input = new ort.Tensor('float32', toNchw(ctx.getImageData(0, 0, S, S).data, S, true), [1, 3, S, S]);
  const out = await runLocked('u2netp.onnx', sess, { [sess.inputNames[0]]: input });
  const pred = out[sess.outputNames[0]].data as Float32Array;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pred.length; i++) { lo = Math.min(lo, pred[i]); hi = Math.max(hi, pred[i]); }
  const range = hi - lo || 1;
  const G = 80; // work on a coarse grid; plenty for deciding "how many things"
  const step = S / G;
  const on = new Uint8Array(G * G);
  let filled = 0;
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    let acc = 0;
    for (let y = 0; y < step; y++) for (let x = 0; x < step; x++) acc += pred[(gy * step + y) * S + gx * step + x];
    if ((acc / (step * step) - lo) / range > threshold) { on[gy * G + gx] = 1; filled++; }
  }
  const seen = new Uint8Array(G * G);
  const blobs: Blob2[] = [];
  for (let start = 0; start < G * G; start++) {
    if (!on[start] || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let minX = G, minY = G, maxX = 0, maxY = 0, area = 0;
    while (stack.length) {
      const cur = stack.pop()!;
      const cx = cur % G, cy = (cur / G) | 0;
      area++;
      minX = Math.min(minX, cx); maxX = Math.max(maxX, cx); minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue;
        const ni = ny * G + nx;
        if (on[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (area / (G * G) >= 0.025) blobs.push({ x: minX / G, y: minY / G, w: (maxX - minX + 1) / G, h: (maxY - minY + 1) / G, area: area / (G * G) });
  }
  blobs.sort((a, b) => b.area - a.area);
  return { blobs: blobs.slice(0, 8), coverage: filled / (G * G) };
}

/** Crop a region (fractions 0-1, with a little margin) of a picture to a JPEG. */
export async function cropToBlob(url: string, box: { x: number; y: number; w: number; h: number }): Promise<Blob> {
  const bmp = await bitmapFrom(url);
  const m = 0.04;
  const x = Math.max(0, box.x - m), y = Math.max(0, box.y - m);
  const w = Math.min(1, box.x + box.w + m) - x, h = Math.min(1, box.y + box.h + m) - y;
  const sx = Math.round(x * bmp.width), sy = Math.round(y * bmp.height);
  const sw = Math.max(8, Math.round(w * bmp.width)), sh = Math.max(8, Math.round(h * bmp.height));
  const scale = Math.min(1, 1200 / Math.max(sw, sh));
  const c = canvasOf(Math.round(sw * scale), Math.round(sh * scale));
  c.getContext('2d')!.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  bmp.close?.();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('crop failed'))), 'image/jpeg', 0.9));
}

/** Make a transparent-background PNG of the main object in a stored photo. Returns its stored path. */
export async function cutoutForPhoto(photoRel: string): Promise<string | null> {
  const blob = await idbGet<Blob>('photos', photoRel);
  if (!blob) return null;
  const [ort, sess, bmp] = await Promise.all([loadOrt(), session('u2netp.onnx'), bitmapFromBlob(blob)]);

  // Work at a moderate size so phones stay quick; the mask is scaled up smoothly.
  const scale = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const W = Math.max(1, Math.round(bmp.width * scale));
  const H = Math.max(1, Math.round(bmp.height * scale));
  const photo = canvasOf(W, H);
  const pctx = photo.getContext('2d', { willReadFrequently: true })!;
  pctx.drawImage(bmp, 0, 0, W, H);
  bmp.close?.();

  const S = 320;
  const small = canvasOf(S, S);
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(photo, 0, 0, S, S);
  const input = new ort.Tensor('float32', toNchw(sctx.getImageData(0, 0, S, S).data, S, true), [1, 3, S, S]);
  const out = await runLocked('u2netp.onnx', sess, { [sess.inputNames[0]]: input });
  const pred = out[sess.outputNames[0]].data as Float32Array; // fused saliency map, S*S

  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < pred.length; i++) { lo = Math.min(lo, pred[i]); hi = Math.max(hi, pred[i]); }
  const range = hi - lo || 1;
  const maskSmall = canvasOf(S, S);
  const mctx = maskSmall.getContext('2d')!;
  const md = mctx.createImageData(S, S);
  for (let i = 0; i < pred.length; i++) {
    const v = Math.round(((pred[i] - lo) / range) * 255);
    md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255;
    md.data[i * 4 + 3] = v;
  }
  mctx.putImageData(md, 0, 0);

  // Scale the mask up to photo size (smooth), then use its alpha as the photo's alpha.
  const maskFull = canvasOf(W, H);
  const fctx = maskFull.getContext('2d', { willReadFrequently: true })!;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(maskSmall, 0, 0, W, H);
  const maskPx = fctx.getImageData(0, 0, W, H).data;
  const img = pctx.getImageData(0, 0, W, H);
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // Sharpen the soft saliency into a clean edge.
      const a = maskPx[i + 3];
      const alpha = a < 70 ? 0 : a > 190 ? 255 : Math.round(((a - 70) / 120) * 255);
      img.data[i + 3] = alpha;
      if (alpha > 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null; // nothing found
  pctx.putImageData(img, 0, 0);

  // Crop to the object with a small margin so tiles show it large.
  const mx = Math.round((maxX - minX) * 0.04) + 2;
  const my = Math.round((maxY - minY) * 0.04) + 2;
  const cx = Math.max(0, minX - mx);
  const cy = Math.max(0, minY - my);
  const cw = Math.min(W, maxX + mx) - cx;
  const ch = Math.min(H, maxY + my) - cy;
  const outC = canvasOf(cw, ch);
  outC.getContext('2d')!.drawImage(photo, cx, cy, cw, ch, 0, 0, cw, ch);
  const png: Blob = await new Promise((resolve, reject) => outC.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the cut-out'))), 'image/png'));
  return saveBlobPhoto(png, 'png');
}

// Handle for the browser tests and for debugging in the console.
if (typeof window !== 'undefined') (window as any).__ml = { findObjects, classifyTopK };

/** Load the engine and both models in the background (while the camera is open) so the first photo is instant. */
export function warmUpMl() {
  session('mobilenetv2-12-int8.onnx').catch(() => {});
  session('u2netp.onnx').catch(() => {});
  labels().catch(() => {});
}
