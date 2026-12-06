// Second visit: the app opens from the saved copy, on a slow phone, without waiting for the network.
const { chromium } = require('playwright');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4173/?sw=1');
  await page.getByText(/Take a photo to begin|Add first photo/).first().waitFor({ timeout: 60000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(2500); // let the worker save everything
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: (0.4 * 1024 * 1024) / 8, uploadThroughput: 50000 });
  const t0 = Date.now();
  await page.reload({ waitUntil: 'commit' });
  await page.getByText(/Take a photo to begin|Add first photo/).first().waitFor({ timeout: 60000 });
  const s = (Date.now() - t0) / 1000;
  console.log(`   second visit on a very slow connection: ${s.toFixed(1)}s`);
  ok(s < 4, 'the second visit opens in under 4 s even on a very slow connection');
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n')[0]); process.exit(1); });
