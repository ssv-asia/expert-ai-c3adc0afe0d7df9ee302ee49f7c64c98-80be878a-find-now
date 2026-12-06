// Home screen on the demo library: counts, instant outline search, filters, and item tracking.
const { chromium } = require('playwright');
const { setType, setStatus } = require('./fold.cjs');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
  const url = 'http://localhost:4173/';
  await page.goto(url + '?demo=1');
  await page.getByText('Garage', { exact: true }).first().waitFor({ timeout: 90000 });
  const body = async () => page.locator('body').innerText();
  await page.getByLabel('Filters', { exact: true }).click(); await page.getByText('Type filter').click();
  ok(await page.getByText('Areas (4)').isVisible() && await page.getByText('Storage (13)').isVisible() && await page.getByText('Items (31)').isVisible(), 'demo library loaded: 4 areas, 13 storage, 31 items');
  await page.mouse.click(200, 60); await page.waitForTimeout(500); // close the sheet without choosing
  ok(/Home Office/.test(await body()) && /Kitchen/.test(await body()), 'home shows the areas');

  const search = page.getByPlaceholder('Search', { exact: true });
  const t0 = Date.now();
  await search.fill('dji');
  await page.getByText('Camera Gear').first().waitFor({ timeout: 3000 });
  const ms = Date.now() - t0;
  const txt = await body();
  ok(/Home Office/.test(txt) && /Standing Desk/.test(txt) && /Camera Gear/.test(txt) && /DJI Osmo Action 4/.test(txt), `search "dji" shows the outline Home Office > Standing Desk > Camera Gear > item (${ms} ms)`);
  await search.fill('osmo actoin'); // typo
  await page.getByText('DJI Osmo Action 4').first().waitFor({ timeout: 3000 }).catch(() => {});
  await search.fill('osmo');
  await page.getByText('DJI Osmo Action 4').first().click();
  await page.getByText(/^Last seen/).waitFor({ timeout: 10000 });
  await page.getByLabel('Mark as seen just now').click();
  await page.getByText('Last seen just now').waitFor({ timeout: 5000 });
  ok(true, '"I saw it" updates last seen to just now');
  await page.getByText('Lent out…', { exact: true }).click();
  await page.getByLabel('Who has it?').fill('Sam');
  await page.getByLabel('Mark as lent').click();
  await page.waitForTimeout(500);
  ok(/Lent to Sam/.test(await body()), 'lending shows who has it');
  ok(/Lent out to Sam/.test(await body()), 'lending is recorded in the history');
  await page.getByText('Set expiry').click();
  await page.getByText('+1 week').click();
  await page.getByText(/^Expires /).waitFor({ timeout: 5000 });
  ok(true, 'expiry date can be set');
  await page.goBack();
  await page.waitForTimeout(500);
  await search.fill('');
  await setType(page, 'Items');
  ok(/Lent to Sam|Lent out/.test(await body()), 'lent items are flagged in the list');
  await setStatus(page, 'Expiring or expired');
  ok(/Expired|Expires/.test(await body()), 'Expiring filter shows dated items');
  console.log('console errors:', errors.length, errors.slice(0, 3));
  ok(errors.length === 0, 'no console errors');
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
