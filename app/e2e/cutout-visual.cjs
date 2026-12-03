// Cuts out real photos with the in-browser pipeline and writes composites (on grey) so the edges can be looked at.
//   QUALITY_DIR=... OUT=/tmp/cut node e2e/cutout-visual.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const dir = process.env.QUALITY_DIR, out = process.env.OUT || '/tmp/cut';
fs.mkdirSync(out, { recursive: true });
const files = fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)).sort().slice(0, +(process.env.N || 6));
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  page.on('console', (m) => { if (/ISNet failed/.test(m.text())) console.log('FALLBACK USED:', m.text()); });
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await page.goto('http://localhost:4173/capture?mode=camera');
  await page.waitForFunction(() => window.__ml, null, { timeout: 60000 });
  for (const f of files) {
    const b64 = fs.readFileSync(path.join(dir, f)).toString('base64');
    for (const q of ['fast', 'best']) {
      const t0 = Date.now();
      const png = await page.evaluate(async ({ b64, q }) => {
        const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const rel = await window.__ml.saveBlobPhoto(new Blob([u8], { type: 'image/jpeg' }), 'jpg');
        const cut = await window.__ml.cutoutForPhoto(rel, q);
        const blob = await window.__ml.idbGet('photos', cut);
        const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]); return btoa(s);
      }, { b64, q });
      fs.writeFileSync(path.join(out, `${f}.${q}.png`), Buffer.from(png, 'base64'));
      console.log(f, q, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
  }
  await b.close();
})().catch((e) => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
