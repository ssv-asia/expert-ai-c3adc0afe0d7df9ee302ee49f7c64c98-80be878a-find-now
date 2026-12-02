// Browser smoke test for the web build.
//   npm i -D playwright && npx playwright install chromium     (once)
//   npx expo export --platform web --output-dir dist
//   node e2e/serve.mjs "$PWD/dist" 4173 &        # static server with SPA fallback
//   node e2e/web-smoke.cjs
// Uses Chromium's fake camera. Screenshots go to your temp folder.
const { chromium } = require('playwright');
const OUT = require('os').tmpdir() + '/findnow-e2e-shots';
require('fs').mkdirSync(OUT, { recursive: true });
const url = 'http://localhost:4173/';
const log = [], errors = [];
const step = (m) => { console.log('•', m); log.push(m); };
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, permissions: ['camera'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

  await page.goto(url);
  await page.getByText('Start with a room').waitFor({ timeout: 30000 });
  await page.screenshot({ path: OUT + '/01-empty.png' });
  ok(true, 'app boots, DB opens, empty state shows');

  // add a room without photo
  await page.getByLabel('Add a place').last().click();
  await page.getByText('Add Without Photo').last().click();
  await page.getByPlaceholder('Name').fill('Bedroom');
  await page.getByText('Save', { exact: true }).last().click();
  await page.getByText('Bedroom').first().waitFor();
  await page.screenshot({ path: OUT + '/02-room.png' });
  ok(true, 'room created and listed');

  // open room, add furniture
  await page.getByText('Bedroom').first().click();
  await page.getByLabel('Add inside').last().click();
  await page.getByText('Add Without Photo').last().click();
  await page.getByPlaceholder('Name').fill('Wardrobe');
  await page.getByText('Save', { exact: true }).last().click();
  await page.getByText('Wardrobe').first().waitFor();
  await page.screenshot({ path: OUT + '/03-inside-room.png' });
  ok(true, 'nested furniture created');

  // capture with fake camera inside wardrobe
  await page.getByText('Wardrobe').first().click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + '/03b-wardrobe-detail.png' });
  await page.getByLabel('Add inside').last().click();
  await page.getByText('Take Photo').last().click();
  await page.getByLabel('Take photo').waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + '/04-camera.png' });
  await page.getByLabel('Take photo').click();
  await page.getByPlaceholder('Name').waitFor({ timeout: 15000 });
  await page.getByPlaceholder('Name').fill('Blue box');
  await page.screenshot({ path: OUT + '/05-review.png' });
  await page.getByText('Save', { exact: true }).last().click();
  await page.getByText('Blue box').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/06-with-photo.png' });
  ok(true, 'camera capture -> save works; tile shows');

  // go to Find tab and search
  await page.goto(url);
  await page.getByText('Places').first().waitFor();
  const persisted = await page.getByText('Bedroom').first().isVisible();
  ok(persisted, 'data persisted across reload (IndexedDB)');

  await page.getByText('Find', { exact: true }).first().click();
  await page.getByPlaceholder('Where is my…').fill('blue');
  await page.getByText('Blue box').first().waitFor({ timeout: 10000 });
  const pathShown = await page.getByText('Bedroom › Wardrobe').first().isVisible();
  await page.screenshot({ path: OUT + '/07-search.png' });
  ok(pathShown, 'search shows full path "Bedroom › Wardrobe"');

  // open item, label screen
  await page.getByText('Blue box').first().click();
  await page.getByText('Label', { exact: true }).first().click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + '/08-label.png' });
  const svgCount = await page.locator('svg').count();
  ok(svgCount > 0, 'QR label renders (svg present)');

  // errors
  const real = errors.filter((e) => !/favicon|DevTools|Download the React/i.test(e));
  console.log('console errors:', real.length); real.slice(0, 8).forEach((e) => console.log('  ', e.slice(0, 200)));
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
