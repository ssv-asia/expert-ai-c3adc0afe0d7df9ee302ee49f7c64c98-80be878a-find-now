// On-device models for the web build. Everything runs in the browser; nothing is uploaded.
//   - Names: EfficientNet-Lite4 (int8, 13 MB, 1000 everyday categories) blended with CLIP ViT-B/32 (int8, 88 MB,
//     open vocabulary, fetched only when the first model is unsure and cached afterwards).
//   - Cut-outs: ISNet (int8, 48 MB, sharp edges) with U²-Net small (4.6 MB) as the instant first pass and fallback.
// Runtime: onnxruntime-web (WASM, ~11 MB), loaded from our own /ort folder, and only when first needed.
import { idbGet } from './idb';
import { bitmapFromBlob } from './bitmap';
import { saveBlobPhoto } from './photos';
import { friendlyLabel, isHiddenLabel } from './labels';
import { beginSharpRun, endSharpRun } from './settings.web';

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
      ort.env.wasm.proxy = true; // run the model in a worker so the screen never freezes while it thinks
      ort.env.logLevel = 'error';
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
    p = loadOrt().then((ort) => ort.InferenceSession.create(`${BASE}/models/${file}`, { executionProviders: ['wasm'], logSeverityLevel: 3, ...(file === ISNET ? { enableCpuMemArena: false, enableMemPattern: false } : {}) }));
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

export type Guess = { name: string; label: string; p: number; group?: 'room' | 'furniture' | 'container' | 'item' };

const EFF = 'efficientnet-lite4-int8.onnx';
const CLIP = 'clip-vit-b32-vision-int8.onnx';
type Box = { x: number; y: number; w: number; h: number };

/** A square view of the picture at the given size: the centre, or a region (fractions, made square with a margin). */
function squareView(bmp: ImageBitmap, size: number, focus?: Box, flip = false): HTMLCanvasElement {
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
  if (focus) {
    const cxm = (focus.x + focus.w / 2) * bmp.width, cym = (focus.y + focus.h / 2) * bmp.height;
    const side = Math.min(Math.max(focus.w * bmp.width, focus.h * bmp.height) * 1.15, Math.max(bmp.width, bmp.height));
    sw = sh = side;
    sx = Math.min(Math.max(0, cxm - side / 2), Math.max(0, bmp.width - side));
    sy = Math.min(Math.max(0, cym - side / 2), Math.max(0, bmp.height - side));
    sw = Math.min(sw, bmp.width - sx);
    sh = Math.min(sh, bmp.height - sy);
    const m = Math.min(sw, sh);
    sw = sh = m;
  } else {
    const side = Math.min(bmp.width, bmp.height);
    sx = (bmp.width - side) / 2;
    sy = (bmp.height - side) / 2;
    sw = sh = side;
  }
  const c = canvasOf(size, size);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  if (flip) { g.translate(size, 0); g.scale(-1, 1); }
  g.drawImage(bmp, sx, sy, sw, sh, 0, 0, size, size);
  return c;
}

async function effProbs(bmp: ImageBitmap, focus?: Box): Promise<Float32Array> {
  const [ort, sess] = await Promise.all([loadOrt(), session(EFF)]);
  const views = [squareView(bmp, 224), squareView(bmp, 224, undefined, true), ...(focus ? [squareView(bmp, 224, focus), squareView(bmp, 224, focus, true)] : [])];
  const acc = new Float32Array(1000);
  for (const v of views) {
    const px = v.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, 224, 224).data;
    const data = new Float32Array(224 * 224 * 3);
    for (let i = 0; i < 224 * 224; i++) for (let k = 0; k < 3; k++) data[i * 3 + k] = (px[i * 4 + k] - 127) / 128;
    const out = await runLocked(EFF, sess, { [sess.inputNames[0]]: new ort.Tensor('float32', data, [1, 224, 224, 3]) });
    const p = out[sess.outputNames[0]].data as Float32Array; // already softmax
    // The focused views count double: they are the object without the clutter around it.
    const w = views.length > 2 && v !== views[0] && v !== views[1] ? 2 : 1;
    for (let i = 0; i < 1000; i++) acc[i] += p[i] * w;
  }
  const total = acc.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < 1000; i++) acc[i] /= total;
  return acc;
}

// ---- open-vocabulary naming (CLIP) ----------------------------------------------------------------------
// Handles things the 1000-category model has never heard of (an action camera, a power bank, a first-aid kit).
// The picture is compared with the text of ~1400 household names whose vectors were worked out ahead of time.
type Vocab = { n: string[]; g: ('room' | 'furniture' | 'container' | 'item')[]; dim: number; emb: Float32Array };
let vocabPromise: Promise<Vocab> | null = null;
function vocab(): Promise<Vocab> {
  vocabPromise ??= fetch(`${BASE}/models/clip-vocab.json`)
    .then((r) => r.json())
    .then((j) => {
      const bin = atob(j.data);
      const emb = new Float32Array(bin.length);
      for (let i = 0; i < bin.length; i++) { const v = bin.charCodeAt(i); emb[i] = (v > 127 ? v - 256 : v) * j.scale; }
      return { n: j.n, g: j.g, dim: j.dim, emb };
    });
  vocabPromise.catch(() => { vocabPromise = null; });
  return vocabPromise;
}

const CLIP_MEAN = [0.48145466, 0.4578275, 0.40821073];
const CLIP_STD = [0.26862954, 0.26130258, 0.27577711];

async function clipProbs(bmp: ImageBitmap, focus?: Box): Promise<{ p: Float32Array; v: Vocab }> {
  const [ort, sess, v] = await Promise.all([loadOrt(), session(CLIP), vocab()]);
  const views = [squareView(bmp, 224), ...(focus ? [squareView(bmp, 224, focus)] : [])];
  const acc = new Float32Array(v.n.length);
  for (const view of views) {
    const px = view.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, 224, 224).data;
    const plane = 224 * 224;
    const data = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) for (let k = 0; k < 3; k++) data[k * plane + i] = (px[i * 4 + k] / 255 - CLIP_MEAN[k]) / CLIP_STD[k];
    const out = await runLocked(CLIP, sess, { [sess.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, 224, 224]) });
    const e = out[sess.outputNames[0]].data as Float32Array;
    let norm = 0;
    for (let i = 0; i < v.dim; i++) norm += e[i] * e[i];
    norm = Math.sqrt(norm) || 1;
    const logits = new Float32Array(v.n.length);
    let max = -Infinity;
    for (let t = 0; t < v.n.length; t++) {
      let d = 0;
      for (let i = 0; i < v.dim; i++) d += e[i] * v.emb[t * v.dim + i];
      logits[t] = (100 * d) / norm;
      if (logits[t] > max) max = logits[t];
    }
    let sum = 0;
    for (let t = 0; t < logits.length; t++) { logits[t] = Math.exp(logits[t] - max); sum += logits[t]; }
    for (let t = 0; t < logits.length; t++) acc[t] += logits[t] / sum / views.length;
  }
  return { p: acc, v };
}

let clipWarm: Promise<unknown> | null = null;
/** Start fetching the open-vocabulary model (88 MB, cached on the device after the first time). */
export function warmUpClip() {
  clipWarm ??= Promise.all([session(CLIP), vocab()]).catch(() => { clipWarm = null; });
  return clipWarm;
}
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/**
 * The best guesses for what is in the picture.
 * First the 1000-category model (fast, precise on things it knows). If it is unsure, the open-vocabulary model is
 * asked too and the two are blended, so unusual things still get a sensible name.
 */
export async function classifyTopK(url: string, k = 5, focus?: Box): Promise<Guess[]> {
  const [names, bmp] = await Promise.all([labels(), bitmapFrom(url)]);
  try {
    const pe = await effProbs(bmp, focus);
    let top = 0;
    for (let i = 0; i < 1000; i++) if (!isHiddenLabel(names[i] ?? '') && pe[i] > top) top = pe[i];

    // Blend with CLIP when the first model is unsure. Never makes the user wait on the big download.
    let blended: Map<string, { name: string; label: string; p: number; group?: Guess['group'] }> | null = null;
    if (top < 0.85) {
      const ready = await withTimeout(clipProbs(bmp, focus), clipWarm ? 20000 : 4000).catch(() => null);
      warmUpClip();
      if (ready) {
        blended = new Map();
        const { p, v } = ready;
        const lowIndex = new Map<string, number>();
        v.n.forEach((n, i) => lowIndex.set(n.toLowerCase(), i));
        const add = (key: string, name: string, pp: number, group?: Guess['group']) => {
          const cur = blended!.get(key);
          if (cur) cur.p += pp; else blended!.set(key, { name, label: key, p: pp, group });
        };
        for (let t = 0; t < v.n.length; t++) if (p[t] > 0.002) add(v.n[t].toLowerCase(), v.n[t], 0.5 * p[t], v.g[t]);
        for (let i = 0; i < 1000; i++) {
          if (pe[i] < 0.002 || isHiddenLabel(names[i] ?? '')) continue;
          const friendly = friendlyLabel(names[i] ?? '');
          const ti = lowIndex.get(friendly.toLowerCase());
          add(friendly.toLowerCase(), friendly, 0.5 * pe[i], ti != null ? v.g[ti] : undefined);
        }
      }
    }
    if (blended) {
      return Array.from(blended.values()).sort((a, b) => b.p - a.p).slice(0, k);
    }
    const merged = new Map<string, Guess>();
    for (let i = 0; i < 1000; i++) {
      if (pe[i] < 0.002 || isHiddenLabel(names[i] ?? '')) continue;
      const name = friendlyLabel(names[i] ?? '');
      const cur = merged.get(name);
      if (cur) cur.p += pe[i]; else merged.set(name, { name, label: (names[i] ?? '').toLowerCase(), p: pe[i] });
    }
    return Array.from(merged.values()).sort((a, b) => b.p - a.p).slice(0, k);
  } finally {
    bmp.close?.();
  }
}

/** Best everyday-object name for the picture, or null if the model is not confident. */
export async function classifyLocal(url: string): Promise<{ name: string; confidence: number } | null> {
  const [top] = await classifyTopK(url, 1);
  if (!top || top.p < 0.2 || !top.name) return null;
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

export type CutoutQuality = 'fast' | 'best';

const ISNET = 'isnet-general-use-int8.onnx';

/** Saliency map (0-1, S*S) for a photo canvas. 'best' uses ISNet (1024 px, crisp edges); 'fast' uses U²-Net small. */
async function saliency(photo: HTMLCanvasElement, quality: CutoutQuality): Promise<{ map: Float32Array; S: number }> {
  const ort = await loadOrt();
  let useBest = quality === 'best' && beginSharpRun();
  if (useBest) {
    try {
      const S = 1024;
      const sess = await session(ISNET);
      const c = canvasOf(S, S);
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(photo, 0, 0, S, S);
      const px = g.getImageData(0, 0, S, S).data;
      const plane = S * S;
      const data = new Float32Array(3 * plane);
      for (let i = 0; i < plane; i++) for (let k = 0; k < 3; k++) data[k * plane + i] = px[i * 4 + k] / 255 - 0.5;
      const out = await runLocked(ISNET, sess, { [sess.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, S, S]) });
      endSharpRun();
      return { map: normalise(out[sess.outputNames[0]].data as Float32Array), S };
    } catch (e) {
      endSharpRun();
      console.warn('ISNet failed, using the small model', e);
      sessions.delete(ISNET);
      useBest = false;
    }
  }
  const S = 320;
  const sess = await session('u2netp.onnx');
  const c = canvasOf(S, S);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(photo, 0, 0, S, S);
  const out = await runLocked('u2netp.onnx', sess, { [sess.inputNames[0]]: new ort.Tensor('float32', toNchw(g.getImageData(0, 0, S, S).data, S, true), [1, 3, S, S]) });
  return { map: normalise(out[sess.outputNames[0]].data as Float32Array), S };
}

function normalise(pred: Float32Array): Float32Array {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pred.length; i++) { lo = Math.min(lo, pred[i]); hi = Math.max(hi, pred[i]); }
  const range = hi - lo || 1;
  const out = new Float32Array(pred.length);
  for (let i = 0; i < pred.length; i++) out[i] = (pred[i] - lo) / range;
  return out;
}

/** Zero out specks: keep only connected regions that are at least `minShare` of the biggest one. */
function keepMainRegions(map: Float32Array, S: number, minShare = 0.12): Uint8Array {
  const G = 256, step = S / G;
  const on = new Uint8Array(G * G);
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    let acc = 0, n = 0;
    for (let y = 0; y < step; y += Math.max(1, step >> 1)) for (let x = 0; x < step; x += Math.max(1, step >> 1)) { acc += map[((gy * step + y) | 0) * S + ((gx * step + x) | 0)]; n++; }
    on[gy * G + gx] = acc / n > 0.5 ? 1 : 0;
  }
  const label = new Int32Array(G * G).fill(-1);
  const sizes: number[] = [];
  for (let st = 0; st < G * G; st++) {
    if (!on[st] || label[st] >= 0) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [st];
    label[st] = id;
    while (stack.length) {
      const cur = stack.pop()!;
      size++;
      const cx = cur % G, cy = (cur / G) | 0;
      if (cx > 0 && on[cur - 1] && label[cur - 1] < 0) { label[cur - 1] = id; stack.push(cur - 1); }
      if (cx < G - 1 && on[cur + 1] && label[cur + 1] < 0) { label[cur + 1] = id; stack.push(cur + 1); }
      if (cy > 0 && on[cur - G] && label[cur - G] < 0) { label[cur - G] = id; stack.push(cur - G); }
      if (cy < G - 1 && on[cur + G] && label[cur + G] < 0) { label[cur + G] = id; stack.push(cur + G); }
    }
    sizes.push(size);
  }
  const biggest = Math.max(0, ...sizes);
  const keep = new Uint8Array(G * G);
  for (let i = 0; i < G * G; i++) if (label[i] >= 0 && sizes[label[i]] >= biggest * minShare) keep[i] = 1;
  // Grow the kept area a little so soft edges and fine detail (fur, handles) survive.
  const grown = new Uint8Array(G * G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    let hit = 0;
    for (let dy = -3; dy <= 3 && !hit; dy++) for (let dx = -3; dx <= 3; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < G && ny < G && keep[ny * G + nx]) { hit = 1; break; }
    }
    grown[y * G + x] = hit;
  }
  return grown;
}

export type CutoutWork = { photo: HTMLCanvasElement; alpha: Uint8ClampedArray; W: number; H: number };

async function photoCanvas(photoRel: string): Promise<{ photo: HTMLCanvasElement; W: number; H: number } | null> {
  const blob = await idbGet<Blob>('photos', photoRel);
  if (!blob) return null;
  const bmp = await bitmapFromBlob(blob);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const W = Math.max(1, Math.round(bmp.width * scale));
  const H = Math.max(1, Math.round(bmp.height * scale));
  const photo = canvasOf(W, H);
  const pctx = photo.getContext('2d', { willReadFrequently: true })!;
  pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(bmp, 0, 0, W, H);
  bmp.close?.();
  return { photo, W, H };
}

/** Find the main object: a photo-sized canvas plus a 0-255 "how much of the object is here" value per pixel. */
export async function detectCutout(photoRel: string, quality: CutoutQuality = 'best'): Promise<CutoutWork | null> {
  const base = await photoCanvas(photoRel);
  if (!base) return null;
  const { photo, W, H } = base;
  const { map, S } = await saliency(photo, quality);
  const keep = keepMainRegions(map, S);

  // Mask -> canvas -> scaled to the photo smoothly (this gives naturally anti-aliased edges).
  const maskSmall = canvasOf(S, S);
  const mctx = maskSmall.getContext('2d')!;
  const md = mctx.createImageData(S, S);
  for (let i = 0; i < map.length; i++) {
    md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255;
    md.data[i * 4 + 3] = Math.round(map[i] * 255);
  }
  mctx.putImageData(md, 0, 0);
  const maskFull = canvasOf(W, H);
  const fctx = maskFull.getContext('2d', { willReadFrequently: true })!;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(maskSmall, 0, 0, W, H);
  const maskPx = fctx.getImageData(0, 0, W, H).data;
  const alpha = new Uint8ClampedArray(W * H);
  const G = 256;
  let any = false;
  for (let y = 0; y < H; y++) {
    const gy = Math.min(G - 1, ((y / H) * G) | 0);
    for (let x = 0; x < W; x++) {
      const m = maskPx[(y * W + x) * 4 + 3] / 255;
      // Smoothstep: crisp edge, no grey halo, soft 1-2 px transition.
      const t = Math.min(1, Math.max(0, (m - 0.2) / 0.6));
      let a = t * t * (3 - 2 * t);
      if (!keep[gy * G + Math.min(G - 1, ((x / W) * G) | 0)]) a = 0;
      alpha[y * W + x] = Math.round(a * 255);
      if (a > 0.5) any = true;
    }
  }
  return any ? { photo, alpha, W, H } : null;
}

// Where each cut-out sits in its photo, so it can be reopened for touching up without detecting again.
const BOXES_KEY = 'findnow.cutBoxes';
type CutBox = [number, number, number, number]; // x, y, photo width, photo height
function readBoxes(): Record<string, CutBox> {
  try {
    return JSON.parse(localStorage.getItem(BOXES_KEY) ?? '{}');
  } catch {
    return {};
  }
}
function rememberBox(rel: string, box: CutBox) {
  try {
    const all = readBoxes();
    all[rel] = box;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete all[k];
    localStorage.setItem(BOXES_KEY, JSON.stringify(all));
  } catch {
    // not critical
  }
}

/** Crop to the object, write a transparent PNG and store it. */
export async function composeCutout(work: CutoutWork): Promise<string | null> {
  const { photo, alpha, W, H } = work;
  const img = photo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H);
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = alpha[y * W + x];
      img.data[(y * W + x) * 4 + 3] = a;
      if (a > 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null; // nothing left
  const full = canvasOf(W, H);
  full.getContext('2d')!.putImageData(img, 0, 0);
  const mx = Math.round((maxX - minX) * 0.04) + 2;
  const my = Math.round((maxY - minY) * 0.04) + 2;
  const cx = Math.max(0, minX - mx);
  const cy = Math.max(0, minY - my);
  const cw = Math.min(W, maxX + mx) - cx;
  const ch = Math.min(H, maxY + my) - cy;
  const outC = canvasOf(cw, ch);
  const octx = outC.getContext('2d', { willReadFrequently: true })!;
  octx.drawImage(full, cx, cy, cw, ch, 0, 0, cw, ch);
  // Fewer distinct colours and a clean transparent background make the PNG several times smaller.
  const px = octx.getImageData(0, 0, cw, ch);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 12) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; }
    d[i] &= 0xf8; d[i + 1] &= 0xf8; d[i + 2] &= 0xf8;
    d[i + 3] = a > 243 ? 255 : a & 0xf0;
  }
  octx.putImageData(px, 0, 0);
  const encode = (type: string, q?: number) => new Promise<Blob | null>((resolve) => outC.toBlob((b) => resolve(b), type, q));
  // WebP keeps transparency at a fraction of the size; browsers without WebP encoding fall back to the reduced-colour PNG.
  let png: Blob | null = null;
  for (const q of [0.6, 0.45, 0.3]) {
    const w = await encode('image/webp', q);
    if (!w || w.type !== 'image/webp') break;
    png = w;
    if (w.size <= 14_000) break;
  }
  png ??= await encode('image/png');
  if (!png) throw new Error('Could not encode the cut-out');
  const rel = await saveBlobPhoto(png, 'png');
  rememberBox(rel, [cx, cy, W, H]);
  return rel;
}

/** Make a transparent-background PNG of the main object in a stored photo. Returns its stored path. */
export async function cutoutForPhoto(photoRel: string, quality: CutoutQuality = 'best'): Promise<string | null> {
  const work = await detectCutout(photoRel, quality);
  return work ? composeCutout(work) : null;
}

/** Reopen an existing cut-out for touching up: its photo plus its mask. Null if its position is not known on this device. */
export async function loadCutoutWork(photoRel: string, cutoutRel: string): Promise<CutoutWork | null> {
  const box = readBoxes()[cutoutRel];
  const [base, blob] = await Promise.all([photoCanvas(photoRel), idbGet<Blob>('photos', cutoutRel)]);
  if (!box || !base || !blob || box[2] !== base.W || box[3] !== base.H) return null;
  const bmp = await bitmapFromBlob(blob);
  const c = canvasOf(bmp.width, bmp.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  bmp.close?.();
  const px = g.getImageData(0, 0, c.width, c.height).data;
  const alpha = new Uint8ClampedArray(base.W * base.H);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const X = x + box[0], Y = y + box[1];
    if (X < base.W && Y < base.H) alpha[Y * base.W + X] = px[(y * c.width + x) * 4 + 3];
  }
  return { photo: base.photo, alpha, W: base.W, H: base.H };
}

// Handle for the browser tests and for debugging in the console.
if (typeof window !== 'undefined') (window as any).__ml = { findObjects, classifyTopK, cutoutForPhoto, detectCutout, composeCutout, loadCutoutWork, saveBlobPhoto, idbGet };

/** Load the engine and both models in the background (while the camera is open) so the first photo is instant. */
export function warmUpMl() {
  session(EFF).catch(() => {});
  session('u2netp.onnx').catch(() => {});
  labels().catch(() => {});
}
