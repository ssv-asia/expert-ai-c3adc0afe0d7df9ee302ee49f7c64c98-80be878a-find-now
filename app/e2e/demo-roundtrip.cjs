// The demo library survives a backup/restore: cut-outs, status, expiry and last seen come back.
const { chromium } = require('playwright');
const { openFold, setType, setStatus } = require('./fold.cjs');
const { unzipSync, strFromU8 } = require('fflate');
const fs = require('fs'), os = require('os'), path = require('path');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'findnow-demo-rt-'));
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
  await page.goto('http://localhost:4173/?demo=1');
  await page.getByText('Garage', { exact: true }).first().waitFor({ timeout: 90000 });
  await page.getByText('Settings', { exact: true }).first().click();
  const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Back up everything').click(); })()]);
  const zipPath = path.join(tmp, dl.suggestedFilename()); await dl.saveAs(zipPath);
  await page.getByText('OK', { exact: true }).last().click();
  const files = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const inv = JSON.parse(strFromU8(files['inventory.json']));
  const cut = Object.keys(files).filter((n) => n.endsWith('-cutout.png'));
  ok(inv.nodes.length === 48 && cut.length === 44, `zip holds 48 nodes and ${cut.length} cut-out PNGs`);
  ok(cut.every((n) => files[n][0] === 0x89 && files[n][1] === 0x50), 'cut-outs are real PNG files');
  ok(inv.nodes.some((n) => n.status === 'lent') && inv.nodes.some((n) => n.expires_at), 'status and expiry are in inventory.json');

  await openFold(page, 'Library');
  await page.getByText('Delete all data').click();
  await page.getByText('Delete All', { exact: true }).click();
  await page.getByText('All data removed.').waitFor({ timeout: 10000 });
  await page.getByText('OK', { exact: true }).last().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
  await fc.setFiles(zipPath);
  await page.getByText(/Imported \d+ entries/).last().waitFor({ timeout: 30000 });
  await page.getByText('OK', { exact: true }).last().click();
  await page.getByText('Places', { exact: true }).first().click();
  await setType(page, 'Items');
  await page.waitForTimeout(1500);
  const body = await page.locator('body').innerText();
  ok(/Lent out/.test(body), 'restored library still flags the lent drill');
  const info = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')].filter((i) => i.offsetParent && /^blob:/.test(i.currentSrc || i.src));
    return imgs.length;
  });
  ok(info > 0, `restored tiles show pictures (${info} visible)`);
  ok(errors.length === 0, 'no console errors ' + errors.slice(0, 2));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
