// Runs the real in-browser naming + cut-out pipeline on real photos and prints what it finds.
//   QUALITY_DIR=/path/to/photos node e2e/ml-quality.cjs   (needs dist served on :4173)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const dir = process.env.QUALITY_DIR;
const files = fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)).sort().slice(0, +(process.env.N || 8));
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await page.goto('http://localhost:4173/capture?mode=camera');
  await page.waitForFunction(() => window.__ml, null, { timeout: 60000 });
  for (const f of files) {
    const b64 = fs.readFileSync(path.join(dir, f)).toString('base64');
    const t0 = Date.now();
    const res = await page.evaluate(async (b64) => {
      const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([u8], { type: 'image/jpeg' }));
      const { blobs } = await window.__ml.findObjects(url);
      const main = blobs[0];
      const focus = main && main.area >= 0.04 && main.area < 0.7 ? main : undefined;
      const g = await window.__ml.classifyTopK(url, 3, focus);
      return g.map((x) => `${x.name} ${x.p.toFixed(2)}`).join(' | ');
    }, b64);
    console.log(f, '=>', res, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
  await b.close();
})().catch((e) => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
