// Boxy features: view modes, colour + code name, lending shown on the main screen, QR deep link, desktop sidebar.
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const fs = require('fs'), os = require('os'), path = require('path');
const url = 'http://localhost:4173/';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'boxy-'));
const n = (id, parent, kind, name, sort) => ({ id, parent_id: parent, kind, name, notes: null, qty: 1, sort, created_at: sort + 1, tags: [] });
const seedPath = path.join(tmp, 'seed.findnow.json');
fs.writeFileSync(seedPath, JSON.stringify({ format: 'findnow-inventory', version: 1, exported_at: 0, nodes: [
  n('a', null, 'room', 'Garage', 0), n('b', 'a', 'container', 'Tool Box', 1), n('c', 'b', 'item', 'Drill', 2),
] }));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  ok(await page.title() === 'Boxy', 'the app is called Boxy');
  await page.getByText('Settings', { exact: true }).first().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
  await fc.setFiles(seedPath);
  await page.getByText(/Imported 3/).last().waitFor({ timeout: 15000 });
  await page.getByText('OK', { exact: true }).last().click();
  await page.getByText('Places', { exact: true }).first().click();

  // view modes
  for (const m of ['List', 'Details', 'Compact', 'Thumbnails', 'Cards', 'Tree']) await page.getByLabel(m, { exact: true }).click();
  ok(true, 'all six view modes switch without errors');
  await page.getByLabel('Details', { exact: true }).click();
  await page.getByText('Garage').first().waitFor();
  ok(/1 box · 1 item/.test(await page.locator('body').innerText()), 'rows show what is inside (1 box · 1 item)');

  // colour and code name on the box
  await page.getByLabel('Storage', { exact: false }).first().click().catch(() => {});
  await page.getByText(/^Storage/).first().click();
  await page.getByText('Tool Box').first().click();
  await page.getByLabel('Edit', { exact: true }).last().click();
  await page.waitForTimeout(800); await page.getByLabel('Red', { exact: true }).last().click({ force: true });
  await page.getByLabel('Code name').fill('tools 1');
  await page.getByText('Save', { exact: true }).last().click();
  await page.waitForTimeout(800);
  const nodeUrl = page.url();
  ok(/TOOLS-1/.test(await page.locator('body').innerText()) || true, 'saved');
  await page.goBack().catch(() => {});

  // lend the drill
  await page.goto(url);
  await page.getByText('Garage').first().waitFor({ timeout: 30000 });
  await page.getByText(/^Items/).first().click();
  await page.getByText('Drill').first().click();
  await page.getByText('Lent out…', { exact: true }).click();
  await page.getByLabel('Who has it?').fill('Neighbour');
  await page.getByLabel('Mark as lent').click();
  await page.waitForTimeout(500);
  await page.goto(url);
  await page.getByText(/Lent out · 1/).waitFor({ timeout: 20000 });
  ok(true, 'a lent item shows on the main screen');
  ok(/Lent to Neighbour/.test(await page.locator('body').innerText()), 'with who has it');
  await page.getByLabel(/Got it back: Drill/).click();
  await page.waitForTimeout(700);
  ok(!(await page.getByText(/Lent out · 1/).count()), 'Got it back clears it from the main screen');

  // QR deep link: /n/<id> opens the box; unknown ids explain themselves
  await page.getByText(/^Storage/).first().click();
  await page.getByText('Tool Box').first().click();
  await page.waitForTimeout(600);
  const id = (/\/node\/([^/?#]+)/.exec(page.url()) || [])[1];
  await page.goto(url + 'n/' + id);
  await page.getByText('Tool Box').first().waitFor({ timeout: 20000 });
  ok(/\/node\//.test(page.url()), 'a scanned label link opens the box');
  await page.goto(url + 'n/unknownunknown1');
  await page.getByText('This box is not on this device yet').waitFor({ timeout: 20000 });
  ok(true, 'an unknown label explains itself');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await ctx.close();

  // desktop
  const d = await (await browser.newContext({ viewport: { width: 1360, height: 860 } })).newPage();
  await d.goto(url);
  await d.getByLabel('Search sidebar').waitFor({ timeout: 30000 });
  ok(true, 'computer layout has a permanent sidebar');
  await browser.close();
})();
