// After one visit the app opens with no connection at all.
const { chromium } = require('playwright');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4173/?sw=1&demo=1');
  await page.getByText('Garage', { exact: true }).first().waitFor({ timeout: 90000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); await page.getByText('Garage', { exact: true }).first().waitFor({ timeout: 30000 }); // second load fills the cache
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.goto('http://localhost:4173/?sw=1');
  await page.getByText('Garage', { exact: true }).first().waitFor({ timeout: 30000 }).then(() => ok(true, 'app and data open offline'), () => ok(false, 'app and data open offline'));
  await page.getByPlaceholder('Search', { exact: true }).fill('mug');
  await page.getByText('Blue Mug').first().waitFor({ timeout: 5000 }).then(() => ok(true, 'search works offline'), () => ok(false, 'search works offline'));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
