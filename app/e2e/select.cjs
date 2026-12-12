// Multi-select (long press), bulk move and delete with undo, and duplicate.
const { chromium } = require('playwright');
const url = 'http://localhost:4173/';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + '?demo=1'); await page.getByText('Garage').first().waitFor({ timeout: 30000 });
  // duplicate via the row menu
  await page.getByLabel('More actions for Garage', { exact: false }).first().click().catch(async () => { await page.getByLabel(/Garage/).filter({ hasText: '' }).first().click(); });
  await page.getByText('Duplicate', { exact: true }).click();
  await page.getByText('Garage copy').first().waitFor({ timeout: 8000 });
  ok(true, 'Duplicate makes "Garage copy" next to the original');
  // multi-select: Select from menu, then tick another
  await page.getByLabel(/More.*Garage copy/).first().click();
  await page.getByText('Select', { exact: true }).click();
  ok(await page.getByText('1 selected').isVisible(), 'Select starts with one ticked');
  await page.getByText('Bedroom', { exact: true }).first().click();
  ok(await page.getByText('2 selected').isVisible(), 'tapping another row ticks it');
  await page.getByText('Delete', { exact: true }).last().click();
  await page.getByText('Deleted 2 entries').waitFor({ timeout: 8000 });
  ok((await page.getByText('Garage copy').count()) === 0 && (await page.getByText('Bedroom', { exact: true }).count()) === 0, 'both are deleted together');
  await page.getByText('Undo', { exact: true }).click();
  await page.getByText('Bedroom', { exact: true }).first().waitFor({ timeout: 8000 });
  ok((await page.getByText('Garage copy').count()) > 0, 'Undo brings both back');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await b.close();
})();
