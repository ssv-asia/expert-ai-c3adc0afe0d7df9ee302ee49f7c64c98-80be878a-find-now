// Fetches the on-device models quietly while the person is looking at the home screen, so the first photo
// is named and cut out without a wait. The service worker keeps what is fetched, so it is downloaded only once.
// Small files always; the big ones (sharp cut-outs, open-vocabulary names) only on a connection that is clearly
// fast and not metered, otherwise they are fetched the first time they are needed.
import { getLocalAi } from './settings';

const BASE = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
let started = false;

const SMALL = ['/ort/ort.wasm.min.js', '/ort/ort-wasm-simd-threaded.mjs', '/ort/ort-wasm-simd-threaded.wasm', '/models/efficientnet-lite4-int8.onnx', '/models/synset.txt', '/models/u2netp.onnx'];
const BIG = ['/models/isnet-general-use-int8.onnx', '/models/clip-vocab.json', '/models/clip-vit-b32-vision-int8.onnx'];

function goodConnection(): boolean {
  const c = (navigator as any).connection;
  if (!c) return false; // Safari does not say: do not guess with 140 MB
  if (c.saveData) return false;
  return c.type === 'wifi' || c.type === 'ethernet' || c.effectiveType === '4g';
}

async function warm(urls: string[]) {
  for (const u of urls) {
    try {
      const r = await fetch(BASE + u, { priority: 'low' } as RequestInit);
      await r.arrayBuffer(); // read it fully so the whole file lands in the cache
    } catch {
      return; // offline or blocked: try again next visit
    }
  }
}

export function prefetchSmartFeatures() {
  if (started || typeof window === 'undefined' || !('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  started = true;
  const run = async () => {
    if (!(await getLocalAi())) return;
    await warm(SMALL);
    if (goodConnection()) await warm(BIG);
  };
  const idle = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => void);
  setTimeout(() => (idle ? idle(run, { timeout: 8000 }) : run()), 3000);
}
