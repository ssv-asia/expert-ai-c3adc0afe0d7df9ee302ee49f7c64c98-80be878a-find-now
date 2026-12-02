// Runs the Worker locally against simulated D1 and R2 (miniflare). `npm test` in backend/.
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { pbkdf2Sync } from 'node:crypto';

const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const mf = new Miniflare({
  modules: true, script: readFileSync(new URL('./worker.js', import.meta.url), 'utf8'),
  d1Databases: { DB: 'test' }, r2Buckets: ['PHOTOS'], bindings: { SEED_KEY: 'seedkey' }, compatibilityDate: '2025-01-01',
});
const db = await mf.getD1Database('DB');
for (const s of readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').split(';').map((x) => x.trim()).filter(Boolean)) await db.exec(s.replace(/\s+/g, ' ') + ';');
const keyFor = (email, pw) => pbkdf2Sync(pw, `findnow:${email}`, 1000, 32, 'sha256').toString('hex');
const call = async (method, path, { token, body, headers = {}, raw } = {}) => {
  const res = await mf.dispatchFetch('http://api.test' + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), Origin: 'https://find.ssv.asia', ...headers }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, h: res.headers, data: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};

let r = await call('GET', '/health');
ok(r.status === 200 && r.h.get('access-control-allow-origin') === 'https://find.ssv.asia', 'health + CORS for find.ssv.asia');
r = await call('GET', '/health', { headers: { Origin: 'https://evil.example' } });
ok(!r.h.get('access-control-allow-origin'), 'no CORS for other origins');

r = await call('POST', '/auth/signup', { body: { email: 'bad', key: keyFor('bad', 'x') } });
ok(r.status === 400, 'rejects invalid email');
r = await call('POST', '/auth/signup', { body: { email: 'a@x.io', key: 'short' } });
ok(r.status === 400, 'rejects malformed key');
r = await call('POST', '/auth/signup', { body: { email: 'A@x.io', name: 'Ann', key: keyFor('a@x.io', 'pw12345678') } });
ok(r.status === 201 && r.data.token && r.data.libraries.length === 1 && r.data.libraries[0].role === 'owner', 'signup creates user + library');
const ann = r.data; const lib = ann.libraries[0].id;
r = await call('POST', '/auth/signup', { body: { email: 'a@x.io', key: keyFor('a@x.io', 'other') } });
ok(r.status === 409, 'duplicate email refused');
r = await call('POST', '/auth/login', { body: { email: 'a@x.io', key: keyFor('a@x.io', 'wrongwrong') } });
ok(r.status === 401, 'wrong password refused');
r = await call('POST', '/auth/login', { body: { email: 'nobody@x.io', key: keyFor('nobody@x.io', 'wrongwrong') } });
ok(r.status === 401 && r.data.error.includes('Email or password'), 'unknown email gives the same message');
r = await call('POST', '/auth/login', { body: { email: 'a@x.io', key: keyFor('a@x.io', 'pw12345678') } });
ok(r.status === 200 && r.data.token, 'login works');
const tok = r.data.token;
r = await call('GET', '/me');
ok(r.status === 401, 'no token -> 401');
r = await call('GET', '/me', { token: tok });
ok(r.status === 200 && r.data.user.email === 'a@x.io', '/me with token');

const rec = (id, name, v) => ({ key: `n:${id}`, v, data: { id, name, parent_id: null, kind: 'room' } });
r = await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [rec('a1', 'Attic', 100), rec('a2', 'Garage', 100), { key: 'e:ev1', v: 100, data: { id: 'ev1', type: 'created' } }] } });
ok(r.status === 200 && r.data.accepted === 3, 'push 3 records');
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: tok });
ok(r.data.records.length === 3 && r.data.seq === 3 && !r.data.more, 'pull returns them with seq');
r = await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [rec('a1', 'Stale', 50)] } });
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: tok });
ok(JSON.parse(r.data.records.find((x) => x.key === 'n:a1').data).name === 'Attic', 'older write loses (last-write-wins)');
r = await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [rec('a1', 'Loft', 200), { key: 'n:a2', v: 200, deleted: true }] } });
r = await call('GET', `/lib/${lib}/pull?since=3`, { token: tok });
ok(r.data.records.length === 2 && r.data.records.some((x) => x.key === 'n:a2' && x.deleted === 1), 'incremental pull has the edit and the tombstone');
r = await call('POST', `/lib/${lib}/push`, { token: tok, body: { records: [{ key: '../x', v: 1, data: {} }, { key: 'n:ok', v: 1, data: { big: 'x'.repeat(30000) } }] } });
ok(r.data.accepted === 0, 'bad key and oversized record skipped');

// photos
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
r = await call('PUT', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok, raw: jpg });
ok(r.status === 200, 'photo upload');
r = await call('GET', `/lib/${lib}/photo/a1/rev1/photo`, { token: tok });
ok(r.status === 200 && Buffer.compare(r.data, jpg) === 0 && r.h.get('content-type') === 'image/jpeg', 'photo download round-trips');
r = await call('GET', `/lib/${lib}/photo/a1/rev1/photo`);
ok(r.status === 401, 'photo needs a session');

// second user: isolation, then join by invite
r = await call('POST', '/auth/signup', { body: { email: 'b@x.io', name: 'Ben', key: keyFor('b@x.io', 'pw12345678') } });
const ben = r.data;
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: ben.token });
ok(r.status === 403, "other users cannot read someone's library");
r = await call('GET', `/lib/${lib}/photo/a1/rev1/photo`, { token: ben.token });
ok(r.status === 403, "other users cannot read someone's photos");
const code = (await call('GET', '/me', { token: tok })).data.libraries[0].invite;
ok(/^[A-Z0-9]{8}$/.test(code), 'owner sees an invite code');
ok(!(await call('GET', '/me', { token: ben.token })).data.libraries.some((l) => l.invite && l.id === lib), 'members never see the invite code');
r = await call('POST', '/lib/join', { token: ben.token, body: { code: 'NOPE0000' } });
ok(r.status === 404, 'bad invite refused');
r = await call('POST', '/lib/join', { token: ben.token, body: { code } });
ok(r.status === 200 && r.data.libraries.length === 2, 'join by invite code');
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: ben.token });
ok(r.status === 200 && r.data.records.length >= 2, 'member can sync the shared library');
r = await call('GET', `/lib/${lib}/members`, { token: tok });
ok(r.data.members.length === 2, 'member list');
r = await call('POST', `/lib/${lib}/invite`, { token: ben.token });
ok(r.status === 403, 'member cannot rotate invite');
r = await call('POST', `/lib/${lib}/invite`, { token: tok });
ok(r.status === 200 && r.data.invite !== code, 'owner rotates invite');
r = await call('POST', `/lib/${lib}/leave`, { token: ben.token });
ok(r.status === 200, 'member can leave');
r = await call('GET', `/lib/${lib}/pull?since=0`, { token: ben.token });
ok(r.status === 403, 'after leaving, access is gone');

// password change + logout
r = await call('POST', '/auth/password', { token: tok, body: { current: keyFor('a@x.io', 'nope'), next: keyFor('a@x.io', 'newpass999') } });
ok(r.status === 401, 'password change needs the current one');
r = await call('POST', '/auth/password', { token: tok, body: { current: keyFor('a@x.io', 'pw12345678'), next: keyFor('a@x.io', 'newpass999') } });
ok(r.status === 200, 'password change');
r = await call('POST', '/auth/login', { body: { email: 'a@x.io', key: keyFor('a@x.io', 'newpass999') } });
ok(r.status === 200, 'login with the new password');
r = await call('POST', '/auth/logout', { token: r.data.token });
ok(r.status === 200, 'logout');

// throttle
let last;
for (let i = 0; i < 10; i++) last = await call('POST', '/auth/login', { body: { email: 'c@x.io', key: keyFor('c@x.io', 'bad' + i) } });
ok(last.status === 429, 'repeated failures are throttled');

// demo is read-only unless seeding
const salt = 'demosalt';
const { createHash } = await import('node:crypto');
const dhash = createHash('sha256').update(`${salt}:${keyFor('demo@ssv.asia', 'finddemo')}`).digest('hex');
await db.prepare("INSERT INTO users(id,email,name,salt,hash,iters,demo,created_at) VALUES ('d','demo@ssv.asia','Demo',?,?,1,1,0)").bind(salt, dhash).run();
await db.prepare("INSERT INTO libraries(id,name,owner_id,invite,seq,created_at) VALUES ('11111111-1111-1111-1111-111111111111','Demo','d',NULL,0,0)").run();
await db.prepare("INSERT INTO members(library_id,user_id,role,joined_at) VALUES ('11111111-1111-1111-1111-111111111111','d','owner',0)").run();
r = await call('POST', '/auth/login', { body: { email: 'demo@ssv.asia', key: keyFor('demo@ssv.asia', 'finddemo') } });
ok(r.status === 200 && r.data.user.demo === true, 'demo@ssv.asia logs in');
const dl = '11111111-1111-1111-1111-111111111111';
r = await call('POST', `/lib/${dl}/push`, { token: r.data.token, body: { records: [rec('d1', 'X', 1)] } });
ok(r.status === 403, 'demo cannot write');
const dt = (await call('POST', '/auth/login', { body: { email: 'demo@ssv.asia', key: keyFor('demo@ssv.asia', 'finddemo') } })).data.token;
r = await call('POST', `/lib/${dl}/push`, { token: dt, headers: { 'X-Seed-Key': 'seedkey' }, body: { records: [rec('d1', 'Seeded', 1)] } });
ok(r.status === 200 && r.data.accepted === 1, 'seeding with the key works');
r = await call('DELETE', '/me', { token: dt });
ok(r.status === 403, 'demo account cannot be deleted');

// delete account wipes data
r = await call('DELETE', '/me', { token: tok });
ok(r.status === 200, 'account deleted');
r = await call('GET', '/me', { token: tok });
ok(r.status === 401, 'sessions die with the account');
const left = await db.prepare('SELECT COUNT(*) c FROM records WHERE library_id = ?').bind(lib).first();
ok(left.c === 0, 'library records removed');
const photo = await (await mf.getR2Bucket('PHOTOS')).list({ prefix: `${lib}/` });
ok(photo.objects.length === 0, 'photos removed');

await mf.dispose();
