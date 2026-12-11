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
const errors = [];
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, permissions: ['camera'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await page.screenshot({ path: OUT + '/01-empty.png' });
  ok(true, 'app boots, DB opens, empty state shows');

  // add a room without photo
  await page.getByLabel('Add', { exact: true }).last().click();
  await page.getByText('Add Without Photo').last().click();
  await page.getByPlaceholder('Name').fill('Bedroom');
  await page.getByText('Save', { exact: true }).last().click();
  await page.getByText('Bedroom').first().waitFor();
  await page.screenshot({ path: OUT + '/02-room.png' });
  ok(true, 'room created and listed');

  // open room, add furniture
  await page.getByText('Bedroom').first().click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/02b-room-detail.png' });
  await page.getByLabel('Add', { exact: true }).last().click();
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
  await page.getByLabel('Add', { exact: true }).last().click();
  await page.getByText('Take Photo').last().click();
  await page.getByLabel('Take photo').waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + '/04-camera.png' });
  await page.getByLabel('Take photo').click();
  await page.getByPlaceholder('Name').waitFor({ timeout: 15000 });
  await page.getByPlaceholder('Name').fill('Blue box');
  await page.getByText('Box / Container', { exact: true }).click(); // the photo analysis may pick another type; one tap sets it
  await page.screenshot({ path: OUT + '/05-review.png' });
  await page.getByText('Save', { exact: true }).last().dblclick(); // double-tap must save only once
  await page.getByText('Blue box').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/06-with-photo.png' });
  ok((await page.getByText('Blue box').count()) === 1, 'camera capture saves once even on a double-tap');

  // go to Find tab and search
  await page.goto(url);
  await page.getByText('Boxy', { exact: true }).first().waitFor();
  const persisted = await page.getByText('Bedroom').first().waitFor({ timeout: 10000 }).then(() => true, () => false);
  ok(persisted, 'data persisted across reload (IndexedDB)');

  // box code is auto-assigned (A01) and search finds by name, path and code
  await page.getByText('Bedroom').first().click();
  await page.getByText('Wardrobe').first().click();
  await page.getByText('A01').first().waitFor({ timeout: 10000 });
  ok(true, 'container got an auto code (A01)');
  await page.getByLabel('Search', { exact: true }).last().click();
  await page.getByPlaceholder(/Search in/).fill('blue');
  await page.getByText('Blue box').last().waitFor({ timeout: 10000 });
  ok(await page.getByText('Bedroom › Wardrobe').last().isVisible(), 'scoped search shows full path "Bedroom › Wardrobe"');
  await page.screenshot({ path: OUT + '/07-search.png' });
  await page.getByPlaceholder(/Search in/).fill('a01');
  await page.getByText('Blue box').last().waitFor({ timeout: 10000 });
  ok(true, 'search by box code works');
  await page.getByText('Whole inventory').click();
  await page.locator('input[placeholder="Search"]:visible').first().fill('wardrobe');
  await page.getByText('Boxes & places').waitFor({ timeout: 10000 });
  ok(true, 'whole-inventory search groups results');
  await page.locator('input[placeholder="Search"]:visible').first().fill('blue');
  await page.getByText('Blue box').last().click();
  await page.getByText('Blue box').last().waitFor();

  // label screen
  await page.waitForTimeout(700);
  await page.getByLabel('Label', { exact: true }).last().click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + '/08-label.png' });
  const svgCount = await page.locator('svg').count();
  ok(svgCount > 0, 'QR label renders (svg present)');

  // errors
  const real = errors.filter((e) => !/favicon|DevTools|Download the React/i.test(e));
  console.log('console errors:', real.length); real.slice(0, 8).forEach((e) => console.log('  ', e.slice(0, 200)));
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
