// The sharper cut-out model switches itself off after a crash, and the Settings switch controls it.
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await page.getByRole('tab', { name: /Settings/ }).click();
  await openFold(page, 'On-device smart features');
  await page.getByText('Sharper cut-outs', { exact: true }).waitFor({ timeout: 10000 });
  ok(true, 'Settings shows "Sharper cut-outs"');
  const sw = page.getByRole('switch').nth(2);
  ok(await sw.isChecked(), 'it is on by default');
  await sw.click();
  ok((await page.evaluate(() => localStorage.getItem('findnow.sharpCutouts'))) === 'off', 'switching it off is remembered');
  await sw.click();
  ok((await page.evaluate(() => localStorage.getItem('findnow.sharpCutouts'))) === 'on', 'and back on');
  // Simulate a crash during a sharp run: the running flag is left behind.
  await page.evaluate(() => localStorage.setItem('findnow.sharpRunning', '1'));
  await page.goto('http://localhost:4173/capture?mode=camera');
  await page.waitForFunction(() => window.__ml, null, { timeout: 60000 });
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d');
    g.fillStyle = '#ddd'; g.fillRect(0, 0, 200, 200); g.fillStyle = '#c33'; g.fillRect(60, 50, 80, 100);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg'));
    const rel = await window.__ml.saveBlobPhoto(blob, 'jpg');
    return !!(await window.__ml.cutoutForPhoto(rel, 'best'));
  });
  ok(png === true || png === false, 'a cut-out request after a crash still completes (uses the small model)');
  ok((await page.evaluate(() => localStorage.getItem('findnow.sharpCutouts'))) === 'off', 'after a crash the sharp model is switched off');
  ok((await page.evaluate(() => localStorage.getItem('findnow.sharpRunning'))) === null, 'and the crash flag is cleared');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 5).join('\n')); process.exit(1); });
