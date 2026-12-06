// Delete a leaf item -> toast with Undo -> item is back.
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const fs = require('fs'), os = require('os'), path = require('path');
const url = 'http://localhost:4173/';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'findnow-undo-'));
const n = (id, parent, kind, name, sort) => ({ id, parent_id: parent, kind, name, notes: null, qty: 1, sort, created_at: sort + 1, tags: [] });
const seedPath = path.join(tmp, 'seed.findnow.json');
fs.writeFileSync(seedPath, JSON.stringify({ format: 'findnow-inventory', version: 1, exported_at: 0, nodes: [
  n('a', null, 'room', 'Attic', 0), n('b', 'a', 'container', 'Box One', 1),
] }));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await page.getByText('Settings', { exact: true }).first().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
  await fc.setFiles(seedPath);
  await page.getByText(/Imported 2/).last().waitFor({ timeout: 15000 });
  await page.getByText('OK', { exact: true }).last().click();
  await page.getByText('Places', { exact: true }).first().click();
  await page.getByText('Attic').first().click();
  await page.waitForTimeout(900);
  await page.getByText('Box One').last().click({ force: true });
  await page.waitForTimeout(900);
  await page.getByLabel('Delete', { exact: true }).last().click();
  await page.getByText(/Deleted “Box One”/).waitFor({ timeout: 10000 });
  ok(true, 'toast shown after delete (no confirm for a leaf)');
  await page.getByText('Undo', { exact: true }).last().click();
  await page.waitForTimeout(800);
  await page.getByText(/INSIDE · 1/i).first().waitFor({ timeout: 10000 });
  ok(true, 'item restored after Undo');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await browser.close();
})();
