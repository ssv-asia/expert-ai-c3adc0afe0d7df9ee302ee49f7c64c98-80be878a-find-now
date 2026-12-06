// Startup profile: what loads, how big, and how long until the first screen is usable (phone-like CPU and network).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const slow = process.env.SLOW !== '0';
  if (slow) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  }
  const reqs = [];
  page.on('response', async (r) => { try { const len = (await r.body()).length; const enc = r.headers()['content-encoding']; reqs.push({ url: r.url().replace('http://localhost:4173', ''), len }); } catch (e) { /* ignore */ } });
  const t0 = Date.now();
  await page.goto('http://localhost:4173/', { waitUntil: 'commit' });
  await page.getByText(/Take a photo to begin|Add first photo/).first().waitFor({ timeout: 120000 });
  const t1 = Date.now();
  await page.waitForTimeout(1500);
  const total = reqs.reduce((a, r) => a + r.len, 0);
  console.log(`first content: ${((t1 - t0) / 1000).toFixed(1)}s  (slow=${slow})  requests=${reqs.length}  bytes=${(total / 1e6).toFixed(2)}MB`);
  reqs.sort((a, b) => b.len - a.len).slice(0, 12).forEach((r) => console.log('  ', (r.len / 1e3).toFixed(0).padStart(7), 'KB', r.url.slice(0, 90)));
  await b.close();
})().catch((e) => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
