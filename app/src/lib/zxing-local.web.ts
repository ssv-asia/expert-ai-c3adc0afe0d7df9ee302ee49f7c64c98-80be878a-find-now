// QR scanning in browsers without a built-in barcode detector (Safari) uses a small WASM decoder.
// By default that decoder is fetched from a public CDN; serve it from our own site instead so it works
// offline and nothing third-party is contacted.
import { setZXingModuleOverrides } from 'barcode-detector';

const BASE = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
setZXingModuleOverrides({
  locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${BASE}/zxing/zxing_reader.wasm` : prefix + path),
});
