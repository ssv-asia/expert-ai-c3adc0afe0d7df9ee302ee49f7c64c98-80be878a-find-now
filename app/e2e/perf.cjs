// "Instant" with a big library: import 4,000 entries, then time typing into search and switching filters.
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const fs = require('fs'), os = require('os'), path = require('path');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const N_ROOMS = 8, N_BOXES = 40, N_ITEMS = 12; // 8 + 8*40 + 8*40*12 = 4,168
const words = ['cable', 'lamp', 'book', 'mug', 'tool', 'camera', 'jacket', 'plant', 'tent', 'drill', 'scarf', 'watch', 'vase', 'tripod', 'charger'];
const nodes = []; let id = 0;
for (let r = 0; r < N_ROOMS; r++) {
  const rid = 'r' + r; nodes.push({ id: rid, parent_id: null, kind: 'room', name: `Room ${r}`, notes: null, qty: 1, sort: r, created_at: 1 + id++, tags: [] });
  for (let b = 0; b < N_BOXES; b++) {
    const bid = `b${r}_${b}`; nodes.push({ id: bid, parent_id: rid, kind: 'container', name: `Box ${r}-${b}`, notes: null, qty: 1, sort: b, created_at: 1 + id++, tags: [] });
    for (let i = 0; i < N_ITEMS; i++) nodes.push({ id: `i${r}_${b}_${i}`, parent_id: bid, kind: 'item', name: `${words[(r + b + i) % words.length]} ${r}${b}${i}`, notes: null, qty: 1, sort: i, created_at: 1 + id++, tags: i % 3 ? [] : ['stuff'] });
  }
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'findnow-perf-'));
const file = path.join(tmp, 'big.findnow.json');
fs.writeFileSync(file, JSON.stringify({ format: 'findnow-inventory', version: 1, exported_at: 0, nodes }));
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await page.getByText('Settings', { exact: true }).first().click();
  const t0 = Date.now();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await openFold(page, 'Backup & share'); await page.getByText('Restore or import').click(); })()]);
  await fc.setFiles(file);
  await page.getByText(/Imported \d+ entries/).last().waitFor({ timeout: 280000 });
  console.log(`   imported ${nodes.length} entries in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.getByText('OK', { exact: true }).last().click();
  await page.getByText('Places', { exact: true }).first().click();
  await page.getByText(new RegExp(`^Items ${N_ROOMS * N_BOXES * N_ITEMS}`)).waitFor({ timeout: 30000 });
  const search = page.getByPlaceholder('Search', { exact: true });
  const times = [];
  for (const q of ['d', 'dr', 'dri', 'dril', 'drill', 'drill 3', 'stuff', 'zzzz']) {
    const t = await page.evaluate(async (q) => {
      const input = document.querySelector('input[aria-label="Search inventory"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      const start = performance.now();
      setter.call(input, q); input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - start;
    }, q);
    times.push(t);
  }
  console.log('   search keystroke to painted result (ms):', times.map((t) => Math.round(t)).join(', '));
  ok(Math.max(...times) < 250, `every keystroke paints within 250 ms on ${nodes.length} entries (max ${Math.round(Math.max(...times))} ms)`);
  await search.fill('');
  const t1 = Date.now();
  await page.getByText(/^Storage \d/).click(); await page.getByText(/^Items \d/).click(); await page.getByText(/^All \d/).click();
  console.log(`   three filter switches: ${Date.now() - t1} ms`);
  ok(errors.length === 0, 'no page errors ' + errors.slice(0, 2));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
