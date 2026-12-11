// Typed custom fields in a real browser: define -> set values -> sort -> search -> backup/restore keeps them.
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const { unzipSync, strFromU8 } = require('fflate');
const fs = require('fs'), os = require('os'), path = require('path');
const url = 'http://localhost:4173/';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'findnow-fields-'));
const n = (id, parent, kind, name, sort) => ({ id, parent_id: parent, kind, name, notes: null, qty: 1, sort, created_at: sort + 1, tags: [] });
const seedPath = path.join(tmp, 'seed.findnow.json');
fs.writeFileSync(seedPath, JSON.stringify({ format: 'findnow-inventory', version: 1, exported_at: 0, nodes: [
  n('a', null, 'room', 'Attic', 0), n('b', 'a', 'container', 'Box One', 1), n('c', 'a', 'container', 'Box Two', 2),
] }));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
  const settle = (ms = 900) => page.waitForTimeout(ms);
  const ack = () => page.getByText('OK', { exact: true }).last().click();

  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await page.getByText('Settings', { exact: true }).first().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
  await fc.setFiles(seedPath);
  await page.getByText(/Imported 3/).last().waitFor({ timeout: 15000 });
  await ack();
  await page.getByText('Places', { exact: true }).first().click();

  // define a Number field "Value" on the Attic
  await page.getByText('Attic').first().click(); await settle();
  await page.getByLabel('Edit', { exact: true }).last().click(); await settle();
  await openFold(page, 'Attributes'); await page.getByText(/Add Attribute/).last().click(); await settle();
  await page.getByLabel('Field name').fill('Value');
  await page.getByText('Number', { exact: true }).last().click();
  await page.getByText('Add Field', { exact: true }).last().click();
  await page.getByText('Value', { exact: true }).last().waitFor({ timeout: 10000 });
  ok(true, 'field "Value" (Number) defined for the Attic');
  await page.getByText('Done', { exact: true }).last().click(); await settle();
  await page.getByText('Cancel', { exact: true }).last().click(); await settle();

  // set values on each box
  for (const [name, val] of [['Box One', '42'], ['Box Two', '7']]) {
    await page.getByText(name).last().click(); await settle();
    await page.getByLabel('Edit', { exact: true }).last().click(); await settle();
    await page.getByLabel('Value', { exact: true }).last().fill(val);
    await page.getByText('Save', { exact: true }).last().click(); await settle();
    ok(await page.getByText(val, { exact: true }).last().isVisible(), `${name} shows Value ${val} on its page`);
    await page.goBack(); await settle();
  }

  // sort by field: ascending numeric -> 7 (Box Two) before 42 (Box One)
  await page.getByLabel('Sort').last().click();
  await page.getByText('By Value').last().click(); await settle();
  const order = await page.evaluate(() => {
    const els = [...document.querySelectorAll('div[dir="auto"]')].filter((e) => /^Box (One|Two)$/.test(e.textContent.trim()) && e.offsetParent);
    return els.map((e) => e.textContent.trim());
  });
  ok(order[0] === 'Box Two' && order[1] === 'Box One', `sort by Value (number) puts 7 before 42 (got ${order.join(', ')})`);

  // search by a field value
  await page.getByLabel('Search', { exact: true }).last().click();
  await page.locator("input[placeholder^=Search]:visible").first().fill("42");
  await page.getByText('Box One').last().waitFor({ timeout: 10000 });
  ok((await page.getByText('Box Two').count()) === 0 || !(await page.getByText('Box Two').last().isVisible()), 'search for "42" finds Box One only');
  await page.getByText('Cancel', { exact: true }).last().click(); await settle();

  // backup -> inspect -> wipe -> restore -> values return
  await page.goto(url); await page.getByText('Attic').first().waitFor({ timeout: 20000 });
  await page.getByText('Settings', { exact: true }).first().click();
  const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Back up everything').click(); })()]);
  const zipPath = path.join(tmp, dl.suggestedFilename()); await dl.saveAs(zipPath);
  await page.getByText('Backed up').last().waitFor(); await ack();
  const inv = JSON.parse(strFromU8(unzipSync(new Uint8Array(fs.readFileSync(zipPath)))['inventory.json']));
  ok(inv.fields?.length === 1 && inv.fields[0].name === 'Value' && inv.fields[0].type === 'number', 'backup lists the field definition');
  ok(inv.nodes.filter((x) => x.attrs).length === 2, 'backup carries both values');

  await openFold(page, 'Library');
  await page.getByText('Delete all data').click();
  await page.getByText('Delete All', { exact: true }).click();
  await page.getByText('All data removed.').waitFor(); await ack();
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
  await fc2.setFiles(zipPath);
  await page.getByText(/Imported 3/).last().waitFor({ timeout: 15000 }); await ack();
  await page.getByText('Places', { exact: true }).first().click();
  await page.getByText('Attic').first().click(); await settle();
  await page.getByText('Box One').last().click(); await settle();
  ok(await page.getByText('42', { exact: true }).last().isVisible(), 'after restore, Box One still has Value 42');

  console.log('console errors:', errors.length);
  errors.slice(0, 5).forEach((e) => console.log('  ', e.slice(0, 200)));
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
