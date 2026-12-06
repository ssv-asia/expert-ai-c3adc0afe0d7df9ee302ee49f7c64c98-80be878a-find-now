// Backup round trip in a real browser: seed -> back up (zip) -> inspect zip -> wipe -> restore -> verify.
//   (build and serve dist first, as for web-smoke.cjs)
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const { unzipSync, strFromU8 } = require('fflate');
const fs = require('fs'), os = require('os'), path = require('path');
const url = 'http://localhost:4173/';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'findnow-rt-'));

// 1x1 JPEG
const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const seed = { format: 'findnow-inventory', version: 1, exported_at: 0, nodes: [
  { id: 'a', parent_id: null, kind: 'room', name: 'Attic', notes: 'Dusty', qty: 1, sort: 0, created_at: 1, tags: ['storage'], photo_b64: JPG },
  { id: 'b', parent_id: 'a', kind: 'container', name: 'Box One', notes: null, qty: 1, sort: 0, created_at: 2, tags: ['xmas'], photo_b64: JPG },
  { id: 'c', parent_id: 'b', kind: 'item', name: 'Lights', notes: null, qty: 3, sort: 0, created_at: 3, tags: [] },
] };
const seedPath = path.join(tmp, 'seed.findnow.json');
fs.writeFileSync(seedPath, JSON.stringify(seed));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });

  const importFile = async (file) => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
    await fc.setFiles(file);
    await page.getByText('Imported', { exact: false }).last().waitFor({ timeout: 15000 });
    const msg = await page.getByText(/Imported \d+ entries/).last().innerText();
    await page.getByText('OK', { exact: true }).last().click();
    return msg;
  };

  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await page.getByText('Settings', { exact: true }).first().click();
  ok((await importFile(seedPath)).includes('3'), 'v1 text file imports (3 entries)');

  const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Back up everything').click(); })()]);
  const zipPath = path.join(tmp, dl.suggestedFilename());
  await dl.saveAs(zipPath);
  await page.getByText('Backed up').last().waitFor({ timeout: 10000 });
  await page.getByText('OK', { exact: true }).last().click();

  const files = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const names = Object.keys(files);
  const inv = JSON.parse(strFromU8(files['inventory.json']));
  const photos = names.filter((n) => n.startsWith('photos/'));
  ok(inv.version === 2 && inv.nodes.length === 3, 'zip has readable inventory.json (v2, 3 nodes)');
  ok(photos.length === 2 && photos.every((n) => files[n][0] === 0xff && files[n][1] === 0xd8), 'photos are real .jpg files inside the zip');
  ok(inv.nodes.every((n) => !n.photo_b64) && inv.nodes.filter((n) => n.photo).length === 2, 'inventory.json points at photo files, not embedded text');
  ok(names.includes('README.txt'), 'zip includes a README');

  // wipe
  await openFold(page, 'Library');
  await page.getByText('Delete all data').click();
  await page.getByText('Delete All', { exact: true }).click();
  await page.getByText('All data removed.').waitFor({ timeout: 10000 });
  await page.getByText('OK', { exact: true }).last().click();

  ok((await importFile(zipPath)).includes('3'), 'zip restores (3 entries)');
  await page.getByText('Places', { exact: true }).first().click();
  await page.getByText('Attic').first().waitFor({ timeout: 10000 });
  ok(true, 'restored data shows in Places');

  console.log('console errors:', errors.length);
  errors.slice(0, 5).forEach((e) => console.log('  ', e.slice(0, 200)));
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
