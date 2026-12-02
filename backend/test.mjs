// Runs the Worker locally against simulated D1 and R2 (miniflare) and a mock Ghost. `npm test` in backend/.
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { startMockGhost } from './mock-ghost.mjs';

const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const ghost = await startMockGhost(8799);
const mf = new Miniflare({
  modules: true, script: readFileSync(new URL('./worker.js', import.meta.url), 'utf8'),
  d1Databases: { DB: 'test' }, r2Buckets: ['PHOTOS'], bindings: { SEED_KEY: 'seedkey', GHOST_URL: 'http://127.0.0.1:8799' }, compatibilityDate: '2025-01-01',
});
const db = await mf.getD1Database('DB');
for (const s of readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').split(';').map((x) => x.trim()).filter(Boolean)) await db.exec(s.replace(/\s+/g, ' ') + ';');
await db.prepare("INSERT INTO users(id,email,name,salt,hash,iters,demo,created_at) VALUES ('d','demo@ssv.asia','Demo','','',0,1,0)").run();
const DL = '11111111-1111-1111-1111-111111111111';
await db.prepare("INSERT INTO libraries(id,name,owner_id,invite,seq,created_at) VALUES (?,'Demo','d',NULL,0,0)").bind(DL).run();
await db.prepare("INSERT INTO members(library_id,user_id,role,joined_at) VALUES (?,'d','owner',0)").bind(DL).run();

let ipn = 0;
const call = async (method, path, { token, body, headers = {}, raw, ip } = {}) => {
  const res = await mf.dispatchFetch('http://api.test' + path, { method, headers: { 'CF-Connecting-IP': ip ?? `10.0.0.${++ipn % 250}`, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), Origin: 'https://find.ssv.asia', ...headers }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, h: res.headers, data: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};
const signIn = async (email, name, code = '123456') => {
  const s = await call('POST', '/auth/start', { body: { email, name } });
  if (s.status !== 200) return { start: s };
  const v = await call('POST', '/auth/verify', { body: { nonce: s.data.nonce, code } });
  return { start: s, verify: v };
};

let r = await call('GET', '/health');
ok(r.status === 200 && r.h.get('access-control-allow-origin') === 'https://find.ssv.asia', 'health + CORS for find.ssv.asia');
r = await call('GET', '/health', { headers: { Origin: 'https://evil.example' } });
ok(!r.h.get('access-control-allow-origin'), 'no CORS for other origins');

// --- Ghost email-code sign-in ---
r = await call('POST', '/auth/start', { body: { email: 'not-an-email' } });
ok(r.status === 400, 'rejects invalid email');
let a = await signIn('New.Person@Example.com', 'Nia');
ok(a.verify?.status === 201 && a.verify.data.token && a.verify.data.libraries[0].role === 'owner', 'a new email signs up through Ghost and gets a library');
ok(ghost.sends.some((x) => x.email === 'new.person@example.com' && x.type === 'signin') && ghost.sends.some((x) => x.email === 'new.person@example.com' && x.type === 'signup' && x.name === 'Nia'), 'unknown member: sign-in is tried, then sign-up with the name');
ok(ghost.members.has('new.person@example.com'), 'the new person is now on the Ghost members list');
ok(a.verify.data.user.email === 'new.person@example.com' && a.verify.data.user.name === 'Nia', 'email is normalised; name kept');
const before = ghost.sends.length;
a = await signIn('member@example.com');
ok(a.verify?.status === 201 && ghost.sends.length === before + 1 && ghost.sends.at(-1).type === 'signin', 'an existing Ghost member gets a plain sign-in code (instant access for existing users)');
ok(a.verify.data.user.name === 'member', 'default name comes from the email');
const member = a.verify.data;
a = await signIn('member@example.com');
ok(a.verify?.status === 200 && a.verify.data.libraries.length === 1 && a.verify.data.libraries[0].id === member.libraries[0].id, 'signing in again returns the same account and library');
r = await call('POST', '/auth/start', { body: { email: 'member@example.com' } });
r = await call('POST', '/auth/verify', { body: { nonce: r.data.nonce, code: '000111' } });
ok(r.status === 401, 'wrong code refused');
r = await call('POST', '/auth/start', { body: { email: 'member@example.com' } });
let last; for (let i = 0; i < 6; i++) last = await call('POST', '/auth/verify', { body: { nonce: r.data.nonce, code: '99999' + i } });
ok(last.status === 429, 'five wrong codes lock that sign-in');
r = await call('POST', '/auth/verify', { body: { nonce: 'unknown', code: '123456' } });
ok(r.status === 410, 'unknown or expired sign-in refused');
r = await call('POST', '/auth/start', { body: { email: 'bounce@example.com' } });
ok(r.status === 502, 'Ghost failure is reported, not hidden');
for (let i = 0; i < 5; i++) last = await call('POST', '/auth/start', { body: { email: 'spam@example.com' } });
ok(last.status === 429, 'emails per address are rate limited');
let lastIp; for (let i = 0; i < 14; i++) lastIp = await call('POST', '/auth/start', { body: { email: `x${i}@example.com` }, ip: '9.9.9.9' });
ok(lastIp.status === 429, 'emails per IP are rate limited');

const tok = member.token, lib = member.libraries[0].id;
r = await call('GET', '/me');
ok(r.status === 401, 'no token -> 401');
r = await call('GET', '/me', { token: tok });
ok(r.status === 200 && r.data.user.email === 'member@example.com', '/me with token');
r = await call('POST', '/auth/signup', { token: tok, body: {} });
ok(r.status === 404, 'password endpoints are gone');

// --- sync ---
const rec = (id, name, v) => ({ key: `n:${id}`, v, data: { id, name, parent_id: null, kind: 'room' } });
r = await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [rec('a1', 'Attic', 100), rec('a2', 'Garage', 100), { key: 'e:ev1', v: 100, data: { id: 'ev1', type: 'created' } }] } });
ok(r.status === 200 && r.data.accepted === 3, 'push 3 records');
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: tok });
ok(r.data.records.length === 3 && r.data.seq === 3 && !r.data.more, 'pull returns them with seq');
await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [rec('a1', 'Stale', 50)] } });
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: tok });
ok(JSON.parse(r.data.records.find((x) => x.key === 'n:a1').data).name === 'Attic', 'older write loses (last-write-wins)');
await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [rec('a1', 'Loft', 200), { key: 'n:a2', v: 200, deleted: true }] } });
r = await call('GET', `/lib/${lib}/pull?since=3`, { token: tok });
ok(r.data.records.length === 2 && r.data.records.some((x) => x.key === 'n:a2' && x.deleted === 1), 'incremental pull has the edit and the tombstone');
r = await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [{ key: '../x', v: 1, data: {} }, { key: 'n:ok', v: 1, data: { big: 'x'.repeat(30000) } }] } });
ok(r.data.accepted === 0, 'bad key and oversized record skipped');

// --- photos and the free-tier caps ---
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
r = await call('PUT', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok, raw: jpg });
ok(r.status === 200, 'photo upload');
r = await call('GET', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok });
ok(r.status === 200 && Buffer.compare(r.data, jpg) === 0 && r.h.get('content-type') === 'image/jpeg', 'photo download round-trips');
r = await call('GET', `/lib/${lib}/photo/a1/rev1/photo`);
ok(r.status === 401, 'photo needs a session');
let usage = await db.prepare('SELECT bytes FROM libraries WHERE id = ?').bind(lib).first();
ok(usage.bytes === jpg.length, 'library byte counter tracks the upload');
await call('PUT', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok, raw: jpg });
usage = await db.prepare('SELECT bytes FROM libraries WHERE id = ?').bind(lib).first();
ok(usage.bytes === jpg.length, 're-uploading the same photo does not double count');
r = await call('DELETE', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok });
usage = await db.prepare('SELECT bytes FROM libraries WHERE id = ?').bind(lib).first();
ok(r.status === 200 && usage.bytes === 0, 'deleting a replaced photo frees its bytes');
r = await call('GET', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok });
ok(r.status === 404, 'deleted photo is gone');
r = await call('PUT', `/lib/${lib}/photo/a1/big1/photo`, { token: tok, raw: Buffer.alloc(3 * 1024 * 1024 + 1) });
ok(r.status === 413, 'a single photo over 3 MB is refused');
await db.prepare('UPDATE libraries SET bytes = ? WHERE id = ?').bind(300 * 1024 * 1024 - 2, lib).run();
r = await call('PUT', `/lib/${lib}/photo/a1/cap1/photo`, { token: tok, raw: jpg });
ok(r.status === 413 && /300 MB/.test(r.data.error), 'a library over 300 MB of photos is refused');
await db.prepare('UPDATE libraries SET bytes = 0 WHERE id = ?').bind(lib).run();
await db.prepare("INSERT OR REPLACE INTO meta(k, v) VALUES ('bytes', ?)").bind(8 * 1024 * 1024 * 1024).run();
r = await call('PUT', `/lib/${lib}/photo/a1/cap2/photo`, { token: tok, raw: jpg });
ok(r.status === 503, 'service-wide storage cap pauses uploads');
await db.prepare("DELETE FROM meta WHERE k = 'bytes'").run();
await db.prepare('INSERT OR REPLACE INTO meta(k, v) VALUES (?, 800000)').bind(`ops:${new Date().toISOString().slice(0, 7)}`).run();
r = await call('PUT', `/lib/${lib}/photo/a1/cap3/photo`, { token: tok, raw: jpg });
ok(r.status === 503, 'monthly write-operation cap pauses uploads');
await db.prepare('DELETE FROM meta').run();
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: tok });
ok(r.status === 200, 'sync of records keeps working while uploads are paused');

// --- sharing ---
a = await signIn('friend@example.com', 'Fay');
const friend = a.verify.data;
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: friend.token });
ok(r.status === 403, "other users cannot read someone's library");
const code = (await call('GET', '/me', { token: tok })).data.libraries[0].invite;
ok(/^[A-Z0-9]{8}$/.test(code), 'owner sees an invite code');
ok(!(await call('GET', '/me', { token: friend.token })).data.libraries.some((l) => l.invite && l.id === lib), 'members never see the invite code');
r = await call('POST', '/lib/join', { token: friend.token, body: { code: 'NOPE0000' } });
ok(r.status === 404, 'bad invite refused');
r = await call('POST', '/lib/join', { token: friend.token, body: { code } });
ok(r.status === 200 && r.data.libraries.length === 2, 'join by invite code');
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: friend.token });
ok(r.status === 200 && r.data.records.length >= 2, 'member can sync the shared library');
r = await call('GET', `/lib/${lib}/members`, { token: tok });
ok(r.data.members.length === 2, 'member list');
r = await call('POST', `/lib/${lib}/invite`, { token: friend.token });
ok(r.status === 403, 'member cannot rotate invite');
r = await call('POST', `/lib/${lib}/invite`, { token: tok });
ok(r.status === 200 && r.data.invite !== code, 'owner rotates invite');
r = await call('POST', `/lib/${lib}/leave`, { token: friend.token });
ok(r.status === 200, 'member can leave');
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: friend.token });
ok(r.status === 403, 'after leaving, access is gone');

// --- logout ---
r = await call('POST', '/auth/logout', { token: friend.token });
r = await call('GET', '/me', { token: friend.token });
ok(r.status === 401, 'logout ends the session');

// --- demo ---
r = await call('POST', '/auth/demo');
ok(r.status === 200 && r.data.user.demo === true, 'one-tap demo session');
const dt = r.data.token;
a = await signIn('demo@ssv.asia', '', '000000');
ok(a.verify?.status === 200 && a.verify.data.user.demo === true, 'demo@ssv.asia signs in with code 000000');
ok(!ghost.sends.some((x) => x.email === 'demo@ssv.asia'), 'the demo never emails Ghost');
a = await signIn('demo@ssv.asia', '', '123456');
ok(a.verify?.status === 401, 'demo refuses any other code');
r = await call('POST', `/lib/${DL}/push`, { token: dt, body: { records: [rec('d1', 'X', 1)] } });
ok(r.status === 403, 'demo cannot write');
r = await call('POST', `/lib/${DL}/push`, { token: dt, headers: { 'X-Seed-Key': 'seedkey' }, body: { records: [rec('d1', 'Seeded', 1)] } });
ok(r.status === 200 && r.data.accepted === 1, 'seeding with the key works');
r = await call('DELETE', '/me', { token: dt });
ok(r.status === 403, 'demo account cannot be deleted');
r = await call('POST', '/lib/join', { token: dt, body: { code } });
ok(r.status === 403, 'demo cannot join libraries');

// --- delete account wipes data ---
await call('PUT', `/lib/${lib}/photo/a1/rev9/photo`, { token: tok, raw: jpg });
await db.prepare("INSERT OR REPLACE INTO meta(k, v) VALUES ('bytes', ?)").bind(jpg.length).run();
r = await call('DELETE', '/me', { token: tok });
ok(r.status === 200, 'account deleted');
r = await call('GET', '/me', { token: tok });
ok(r.status === 401, 'sessions die with the account');
ok((await db.prepare('SELECT COUNT(*) c FROM records WHERE library_id = ?').bind(lib).first()).c === 0, 'library records removed');
ok((await (await mf.getR2Bucket('PHOTOS')).list({ prefix: `${lib}/` })).objects.length === 0, 'photos removed');
ok(((await db.prepare("SELECT v FROM meta WHERE k = 'bytes'").first())?.v ?? 0) === 0, 'service-wide byte counter goes back down');

await mf.dispose();
ghost.close();
