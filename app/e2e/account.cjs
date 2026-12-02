// Accounts and sync across separate browsers, against the real Worker on simulated D1/R2 and a mock Ghost (code 123456).
//   node backend/dev.mjs 8787 &   node e2e/serve.mjs dist 4173 &   node e2e/account.cjs
const { chromium } = require('playwright');
const APP = 'http://localhost:4173/?api=http://localhost:8787';
const API = 'http://localhost:8787';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const EMAIL = `owner${Date.now()}@example.com`;
const errors = [];
const post = (path, body, token, extra = {}) => fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

async function newDevice(browser, label) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(400|401|403|404|409|410|429)/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
  return page;
}
const openAccount = async (page) => {
  const tab = page.getByRole('tab', { name: /Settings/ });
  if (await tab.count()) await tab.first().click(); else await page.getByText('Settings', { exact: true }).first().click();
  await page.getByText(/Sign in or create an account|Read-only demo|synced|Syncing|not synced/).first().click();
};
const emailCode = async (page, email, name, code = '123456') => {
  await page.getByLabel('Email').fill(email);
  if (name) await page.getByLabel('Your name (for a new account)').fill(name);
  await page.getByText('Email me a code', { exact: true }).click();
  await page.getByLabel('Six-digit code').waitFor({ timeout: 20000 });
  await page.getByLabel('Six-digit code').fill(code);
};
const nodes = (page) => page.evaluate(() => window.__seed.nodes());
const synced = async (page) => (await page.evaluate(() => JSON.parse(localStorage.getItem('findnow.account') || 'null')))?.lastSyncAt;
const waitFor = async (fn, ms = 20000, step = 250) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, step)); } return false; };
const tokenFor = async (email) => { const s = await post('/auth/start', { email }); return (await post('/auth/verify', { nonce: s.nonce, code: '123456' })); };

(async () => {
  const browser = await chromium.launch();

  // --- seed the demo account the way production is seeded: export from a device that has the demo loaded ---
  const seeder = await newDevice(browser, 'seeder');
  await seeder.goto(APP + '&demo=1');
  await seeder.getByText('Find Now', { exact: true }).first().waitFor({ timeout: 60000 });
  await waitFor(async () => (await nodes(seeder)).length >= 40, 60000);
  const dump = await seeder.evaluate(() => window.__seed.export());
  ok(dump.records.length > 50 && dump.photos.length > 30, `export has ${dump.records.length} records and ${dump.photos.length} photos`);
  const dl = await post('/auth/demo');
  const demoLib = dl.libraries[0].id;
  for (let i = 0; i < dump.records.length; i += 100) {
    const r = await fetch(`${API}/lib/${demoLib}/push`, { method: 'POST', headers: { Authorization: `Bearer ${dl.token}`, 'X-Seed-Key': 'seedkey', 'Content-Type': 'application/json' }, body: JSON.stringify({ records: dump.records.slice(i, i + 100) }) });
    if (!r.ok) throw new Error('seed push failed ' + r.status);
  }
  for (const p of dump.photos) {
    const r = await fetch(`${API}/lib/${demoLib}/photo/${p.nodeId}/${p.rev}/${p.kind}`, { method: 'PUT', headers: { Authorization: `Bearer ${dl.token}`, 'X-Seed-Key': 'seedkey' }, body: Buffer.from(p.b64, 'base64') });
    if (!r.ok) throw new Error('seed photo failed ' + r.status);
  }
  ok(true, 'demo account seeded');
  const localCount = (await nodes(seeder)).length;

  // --- device 1: create an account with an emailed code; the demo library on this device is uploaded ---
  const d1 = seeder;
  await openAccount(d1);
  await emailCode(d1, EMAIL, 'Tester');
  ok(await waitFor(() => synced(d1), 90000), 'sign-up with an emailed code completes and syncs');
  const mine = await tokenFor(EMAIL);
  const myLib = mine.libraries[0].id;
  ok(mine.user.name === 'Tester', 'the account is named from the form');
  const pulled = await (await fetch(`${API}/lib/${myLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${mine.token}` } })).json();
  ok(pulled.records.filter((r) => r.key.startsWith('n:')).length === localCount, `server holds all ${localCount} local nodes`);
  ok(pulled.records.some((r) => r.key.startsWith('e:')) && pulled.records.some((r) => r.key.startsWith('p:')), 'events and people synced too');

  // --- device 2: same email, new code, everything arrives with photos ---
  const d2 = await newDevice(browser, 'device2');
  await d2.goto(APP);
  await d2.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await openAccount(d2);
  await emailCode(d2, EMAIL, '');
  ok(await waitFor(async () => (await nodes(d2)).length === localCount, 90000), 'device 2 receives every node');
  const photoCount = await d2.evaluate(async () => { const db = await new Promise((res) => { const r = indexedDB.open('findnow'); r.onsuccess = () => res(r.result); }); return new Promise((res) => { const q = db.transaction('photos').objectStore('photos').count(); q.onsuccess = () => res(q.result); }); });
  ok(photoCount >= 30, `device 2 downloaded the photos (${photoCount})`);

  // --- edits travel both ways ---
  const target = (await nodes(d2)).find((n) => n.kind === 'item');
  await d2.evaluate(([id]) => window.__seed.rename(id, 'Renamed on device two'), [target.id]);
  await d2.evaluate(() => window.__seed.sync());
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
  await emailCode(d3, `friend${Date.now()}@example.com`, 'Friend');
  await waitFor(() => synced(d3), 60000);
  await openAccount(d3);
  await d3.getByLabel('Code from the owner').fill(code);
  await d3.getByText('Join library', { exact: true }).click();
  await d3.getByText('Join', { exact: true }).last().click();
  ok(await waitFor(async () => (await nodes(d3)).length >= localCount - 1, 90000), 'invited person receives the shared library');

  // --- a wrong code is refused with a clear message ---
  const d4 = await newDevice(browser, 'wrongcode');
  await d4.goto(APP);
  await d4.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  await openAccount(d4);
  await emailCode(d4, EMAIL, '', '000111');
  ok(await d4.getByText('That code is not right or has expired.').waitFor({ timeout: 20000 }).then(() => true).catch(() => false), 'wrong code shows a clear message');

  // --- demo: opens the seeded library, read-only ---
  await d4.getByText('Different email', { exact: true }).click();
  await d4.getByText('Open the demo library').click();
  const demoNodes = (await (await fetch(`${API}/lib/${demoLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${dl.token}` } })).json()).records.filter((r) => r.key.startsWith('n:') && !r.deleted).length;
  ok(await waitFor(async () => (await nodes(d4)).length === demoNodes, 90000), `demo library opens from demo@ssv.asia (${demoNodes} items)`);
  const dn = (await nodes(d4)).find((n) => n.kind === 'item');
  await d4.evaluate(([id]) => window.__seed.rename(id, 'Local scribble'), [dn.id]);
  await d4.evaluate(() => window.__seed.sync());
  const demoAfter = await (await fetch(`${API}/lib/${demoLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${dl.token}` } })).json();
  ok(!demoAfter.records.some((r) => (r.data || '').includes('Local scribble')), 'demo stays read-only on the server');

  // --- replacing a photo removes the old file from the server (keeps free storage from filling up) ---
  const withPhoto = (await nodes(d1)).find((n) => n.photo_uri && n.kind === 'item' && !n.deleted_at);
  const rec = async () => JSON.parse((await (await fetch(`${API}/lib/${myLib}/pull?since=0&limit=500`, { headers: { Authorization: `Bearer ${mine.token}` } })).json()).records.find((r) => r.key === 'n:' + withPhoto.id).data);
  const oldRev = (await rec()).photo_rev;
  await d1.evaluate(([id]) => window.__seed.replacePhoto(id), [withPhoto.id]);
  await d1.evaluate(() => window.__seed.sync());
  const newRev = (await rec()).photo_rev;
  ok(oldRev && newRev && oldRev !== newRev, 'a replaced photo gets a new revision on the server');
  const oldGet = await fetch(`${API}/lib/${myLib}/photo/${withPhoto.id}/${oldRev}/photo`, { headers: { Authorization: `Bearer ${mine.token}` } });
  const newGet = await fetch(`${API}/lib/${myLib}/photo/${withPhoto.id}/${newRev}/photo`, { headers: { Authorization: `Bearer ${mine.token}` } });
  ok(oldGet.status === 404 && newGet.status === 200, 'the old photo file is deleted, the new one is served');

  console.log('console errors:', errors.length);
  errors.slice(0, 6).forEach((e) => console.log('  ', e.slice(0, 220)));
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
