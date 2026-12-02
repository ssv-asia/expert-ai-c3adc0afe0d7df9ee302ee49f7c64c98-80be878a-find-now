// Accounts and sync across separate browsers, against the real Worker on simulated D1/R2.
//   node backend/dev.mjs 8787 &   node e2e/serve.mjs dist 4173 &   node e2e/account.cjs
const { chromium } = require('playwright');
const { pbkdf2Sync } = require('node:crypto');
const APP = 'http://localhost:4173/?api=http://localhost:8787';
const API = 'http://localhost:8787';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const key = (e, p) => pbkdf2Sync(p, `findnow:${e}`, 310000, 32, 'sha256').toString('hex');
const EMAIL = `owner${Date.now()}@example.com`, PW = 'correct horse battery';
const errors = [];

async function newDevice(browser, label) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(401|403|404|409|429)/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
  return page;
}
const openAccount = async (page) => {
  await page.getByText('Settings', { exact: true }).first().click();
  await page.getByText(/Sign in or create an account|Read-only demo|synced|Syncing|not synced/).first().click();
};
const nodes = (page) => page.evaluate(() => window.__seed.nodes());
const waitFor = async (fn, ms = 20000, step = 250) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, step)); } return false; };

(async () => {
  const browser = await chromium.launch();

  // --- seed the demo account the way production is seeded: export from a device that has the demo loaded ---
  const seeder = await newDevice(browser, 'seeder');
  await seeder.goto(APP + '&demo=1');
  await seeder.getByText('Find Now', { exact: true }).first().waitFor({ timeout: 60000 });
  await waitFor(async () => (await nodes(seeder)).length >= 40, 60000);
  const dump = await seeder.evaluate(() => window.__seed.export());
  ok(dump.records.length > 50 && dump.photos.length > 30, `export has ${dump.records.length} records and ${dump.photos.length} photos`);
  const dl = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@ssv.asia', key: key('demo@ssv.asia', 'finddemo') }) })).json();
  const demoLib = dl.libraries[0].id;
  for (let i = 0; i < dump.records.length; i += 200) {
    const r = await fetch(`${API}/lib/${demoLib}/push`, { method: 'POST', headers: { Authorization: `Bearer ${dl.token}`, 'X-Seed-Key': 'seedkey', 'Content-Type': 'application/json' }, body: JSON.stringify({ records: dump.records.slice(i, i + 200) }) });
    if (!r.ok) throw new Error('seed push failed ' + r.status);
  }
  for (const p of dump.photos) {
    const r = await fetch(`${API}/lib/${demoLib}/photo/${p.nodeId}/${p.rev}/${p.kind}`, { method: 'PUT', headers: { Authorization: `Bearer ${dl.token}`, 'X-Seed-Key': 'seedkey' }, body: Buffer.from(p.b64, 'base64') });
    if (!r.ok) throw new Error('seed photo failed ' + r.status);
  }
  ok(true, 'demo account seeded');
  const localCount = (await nodes(seeder)).length;

  // --- device 1: create an account; the demo library on this device is uploaded ---
  const d1 = seeder;
  await openAccount(d1);
  await d1.getByLabel('Your name').fill('Tester');
  await d1.getByLabel('Email').fill(EMAIL);
  await d1.getByLabel('Password').fill(PW);
  await d1.getByRole('button', { name: 'Create account' }).or(d1.getByText('Create account', { exact: true }).last()).click();
  ok(await waitFor(async () => (await d1.evaluate(() => JSON.parse(localStorage.getItem('findnow.account') || 'null')))?.lastSyncAt, 90000), 'sign-up completes and syncs');
  const mine = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, key: key(EMAIL, PW) }) })).json();
  const myLib = mine.libraries[0].id;
  const pulled = await (await fetch(`${API}/lib/${myLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${mine.token}` } })).json();
  ok(pulled.records.filter((r) => r.key.startsWith('n:')).length === localCount, `server holds all ${localCount} local nodes`);
  ok(pulled.records.some((r) => r.key.startsWith('e:')) && pulled.records.some((r) => r.key.startsWith('p:')), 'events and people synced too');

  // --- device 2: sign in and get everything, photos included ---
  const d2 = await newDevice(browser, 'device2');
  await d2.goto(APP);
  await d2.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await openAccount(d2);
  await d2.getByText('Sign in', { exact: true }).first().click();
  await d2.getByLabel('Email').fill(EMAIL);
  await d2.getByLabel('Password').fill(PW);
  await d2.getByText('Sign in', { exact: true }).last().click();
  ok(await waitFor(async () => (await nodes(d2)).length === localCount, 90000), 'device 2 receives every node');
  const photoCount = await d2.evaluate(async () => { const db = await new Promise((res) => { const r = indexedDB.open('findnow'); r.onsuccess = () => res(r.result); }); return new Promise((res) => { const q = db.transaction('photos').objectStore('photos').count(); q.onsuccess = () => res(q.result); }); });
  ok(photoCount >= 30, `device 2 downloaded the photos (${photoCount})`);

  // --- edits travel both ways ---
  const target = (await nodes(d2)).find((n) => n.kind === 'item');
  await d2.evaluate(([id]) => window.__seed.rename(id, 'Renamed on device two'), [target.id]);
  await waitFor(async () => (await d2.evaluate(() => window.__seed.sync()), true), 5000);
  await d1.evaluate(() => window.__seed.sync());
  ok(await waitFor(async () => (await nodes(d1)).find((n) => n.id === target.id)?.name === 'Renamed on device two', 20000), 'rename on device 2 shows up on device 1');
  await d1.evaluate(([id]) => window.__seed.remove(id), [target.id]);
  await d1.evaluate(() => window.__seed.sync());
  await d2.evaluate(() => window.__seed.sync());
  ok(await waitFor(async () => !(await nodes(d2)).find((n) => n.id === target.id && !n.deleted_at), 20000), 'delete on device 1 reaches device 2');

  // --- invite: a second person joins and sees the library ---
  await openAccount(d1);
  const code = await d1.getByLabel(/^Invite code /).getAttribute('aria-label').then((a) => a.replace('Invite code ', ''));
  ok(/^[A-Z0-9]{8}$/.test(code), `owner sees invite code ${code}`);
  const d3 = await newDevice(browser, 'friend');
  await d3.goto(APP);
  await d3.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await openAccount(d3);
  await d3.getByLabel('Your name').fill('Friend');
  await d3.getByLabel('Email').fill(`friend${Date.now()}@example.com`);
  await d3.getByLabel('Password').fill('another good password');
  await d3.getByText('Create account', { exact: true }).last().click();
  await waitFor(async () => (await d3.evaluate(() => JSON.parse(localStorage.getItem('findnow.account') || 'null')))?.lastSyncAt, 60000);
  await openAccount(d3);
  await d3.getByLabel('Code from the owner').fill(code);
  await d3.getByText('Join library', { exact: true }).click();
  await d3.getByText('Join', { exact: true }).last().click();
  ok(await waitFor(async () => (await nodes(d3)).length >= localCount - 1, 90000), 'invited person receives the shared library');

  // --- sign out keeps data; wrong password is refused ---
  const d4 = await newDevice(browser, 'wrongpw');
  await d4.goto(APP);
  await d4.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await openAccount(d4);
  await d4.getByText('Sign in', { exact: true }).first().click();
  await d4.getByLabel('Email').fill(EMAIL);
  await d4.getByLabel('Password').fill('not the password');
  await d4.getByText('Sign in', { exact: true }).last().click();
  ok(await d4.getByText('Email or password is not right.').waitFor({ timeout: 20000 }).then(() => true).catch(() => false), 'wrong password shows a clear message');

  // --- demo: opens the seeded library, read-only ---
  await d4.getByText('Open the demo library').click();
  const demoNodes = (await (await fetch(`${API}/lib/${demoLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${dl.token}` } })).json()).records.filter((r) => r.key.startsWith('n:') && !r.deleted).length;
  ok(await waitFor(async () => (await nodes(d4)).length === demoNodes, 90000), `demo library opens from demo@ssv.asia (${demoNodes} items)`);
  const dn = (await nodes(d4)).find((n) => n.kind === 'item');
  await d4.evaluate(([id]) => window.__seed.rename(id, 'Local scribble'), [dn.id]);
  await d4.evaluate(() => window.__seed.sync());
  const demoAfter = await (await fetch(`${API}/lib/${demoLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${dl.token}` } })).json();
  ok(!demoAfter.records.some((r) => (r.data || '').includes('Local scribble')), 'demo stays read-only on the server');

  console.log('console errors:', errors.length);
  errors.slice(0, 6).forEach((e) => console.log('  ', e.slice(0, 220)));
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
