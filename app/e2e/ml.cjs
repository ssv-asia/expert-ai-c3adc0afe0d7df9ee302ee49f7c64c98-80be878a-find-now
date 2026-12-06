// On-device models in a real browser (web build). Needs a real photo of a single object:
//   ML_TEST_IMAGE=/path/to/photo.jpg node e2e/ml.cjs
// Checks: on by default -> name suggestion from the photo -> auto cut-out with real transparency -> "Original" restores.
const { openFold } = require('./fold.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const url = 'http://localhost:4173/';
const img = process.env.ML_TEST_IMAGE;
if (!img || !fs.existsSync(img)) { console.error('Set ML_TEST_IMAGE to a photo file.'); process.exit(2); }
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
  page.on('request', (r) => { const u = new URL(r.url()); if (/^https?:/.test(r.url()) && u.host !== 'localhost:4173') requests.push(u.host); });
  const settle = (ms = 900) => page.waitForTimeout(ms);

  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });

  // opt in
  await page.getByText('Settings', { exact: true }).first().click(); await settle();
  await openFold(page, 'On-device smart features');
  ok(await page.getByRole('switch').first().isChecked(), 'on-device smart features are on by default');
  await page.getByText('Places', { exact: true }).first().click(); await settle();

  // add a photo from the library
  await page.getByLabel('Add', { exact: true }).last().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Choose from Library').last().click()]);
  await fc.setFiles(img);
  const t0 = Date.now();
  const nameBox = page.getByPlaceholder(/Name|Thinking/);
  await nameBox.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => { const i = [...document.querySelectorAll('input')].find((x) => /Name/.test(x.placeholder)); return i && i.value && i.value.length > 1; }, null, { timeout: 120000 });
  const suggested = await page.locator('input').evaluateAll((els) => (els.find((x) => /Name/.test(x.placeholder)) || {}).value);
  console.log(`   suggested name: "${suggested}" after ${((Date.now() - t0) / 1000).toFixed(1)} s (includes the one-time model load)`);
  ok(!!suggested && suggested !== 'Untitled', 'a name was suggested on the device from the photo');

  await page.getByText('Save', { exact: true }).last().click();
  await page.getByText(suggested, { exact: true }).first().waitFor({ timeout: 20000 });
  await page.getByText(suggested, { exact: true }).first().click(); await settle(1500);

  // auto cut-out arrives in the background
  const t1 = Date.now();
  await page.getByText('Original', { exact: true }).last().waitFor({ timeout: 120000 });
  console.log(`   cut-out ready ${((Date.now() - t1) / 1000).toFixed(1)} s after opening the page`);
  const stats = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')].filter((i) => i.offsetParent);
    const src = imgs.map((i) => i.currentSrc || i.src).filter((s) => s.startsWith('blob:')).pop();
    const bmp = await createImageBitmap(await (await fetch(src)).blob());
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let clear = 0, solid = 0;
    for (let i = 3; i < d.length; i += 4) { if (d[i] < 20) clear++; else if (d[i] > 235) solid++; }
    const n = d.length / 4;
    return { w: bmp.width, h: bmp.height, clear: clear / n, solid: solid / n };
  });
  console.log(`   cut-out ${stats.w}x${stats.h}, transparent ${(stats.clear * 100).toFixed(0)}%, opaque ${(stats.solid * 100).toFixed(0)}%`);
  ok(stats.clear > 0.05 && stats.solid > 0.2, 'cut-out has both a transparent background and a solid subject');

  await page.getByText('Original', { exact: true }).last().click();
  await page.getByText('Cut out', { exact: true }).last().waitFor({ timeout: 10000 });
  ok(true, '"Original" removes the cut-out and offers "Cut out" again');

  ok(requests.length === 0, `no requests left localhost (external hosts seen: ${requests.length ? [...new Set(requests)].join(', ') : 'none'})`);
  console.log('console errors:', errors.length);
  errors.slice(0, 5).forEach((e) => console.log('  ', e.slice(0, 200)));
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
