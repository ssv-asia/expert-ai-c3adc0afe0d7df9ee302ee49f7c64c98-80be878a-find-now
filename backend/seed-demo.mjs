// Seeds the read-only demo@ssv.asia account straight into D1 and R2 through the Cloudflare REST API.
//   node seed-demo.mjs demo-dump.json      (dump = window.__seed.export() from a device that loaded ?demo=1)
//   env: CF_ACCOUNT_ID [CF_API_TOKEN]; run with NODE_USE_ENV_PROXY=1 behind a proxy.
// Re-running replaces the demo library's records.
import { readFileSync } from 'node:fs';
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';

const A = process.env.CF_ACCOUNT_ID;
const B = 'https://api.cloudflare.com/client/v4';
const headers = process.env.CF_API_TOKEN ? { Authorization: `Bearer ${process.env.CF_API_TOKEN}` } : {};
const dump = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const DEMO_LIB = '00000000-0000-4000-8000-00000000d3a0';

async function cf(method, path, body, extra = {}) {
  const res = await fetch(B + path, { method, headers: { ...headers, ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!j.success) throw new Error(`${method} ${path}: ${JSON.stringify(j.errors ?? j)}`);
  return j.result;
}
const dbs = await cf('GET', `/accounts/${A}/d1/database?name=findnow`);
const dbId = dbs.find((d) => d.name === 'findnow').uuid;
const q = (sql, params = []) => cf('POST', `/accounts/${A}/d1/database/${dbId}/query`, { sql, params });
const batch = (stmts) => cf('POST', `/accounts/${A}/d1/database/${dbId}/query`, { batch: stmts });

const key = pbkdf2Sync('finddemo', 'findnow:demo@ssv.asia', 310000, 32, 'sha256').toString('hex');
const salt = randomBytes(12).toString('hex');
const hash = createHash('sha256').update(`${salt}:${key}`).digest('hex');
await q("INSERT INTO users(id,email,name,salt,hash,iters,demo,created_at) VALUES ('demo-user','demo@ssv.asia','Demo',?,?,1,1,?) ON CONFLICT(email) DO UPDATE SET salt=excluded.salt, hash=excluded.hash, demo=1", [salt, hash, Date.now()]);
await q("INSERT OR IGNORE INTO libraries(id,name,owner_id,invite,seq,created_at) VALUES (?,'Demo library','demo-user',NULL,0,?)", [DEMO_LIB, Date.now()]);
await q("INSERT OR IGNORE INTO members(library_id,user_id,role,joined_at) VALUES (?,'demo-user','owner',?)", [DEMO_LIB, Date.now()]);
await q('DELETE FROM records WHERE library_id = ?', [DEMO_LIB]);

let seq = 0;
for (let i = 0; i < dump.records.length; i += 40) {
  const chunk = dump.records.slice(i, i + 40);
  await batch(chunk.map((r) => ({ sql: 'INSERT INTO records(library_id,key,v,seq,deleted,data) VALUES (?,?,?,?,0,?)', params: [DEMO_LIB, r.key, r.v, ++seq, JSON.stringify(r.data)] })));
}
await q('UPDATE libraries SET seq = ? WHERE id = ?', [seq, DEMO_LIB]);
console.log('records', seq);

let n = 0;
for (const p of dump.photos) {
  const k = `${DEMO_LIB}/${p.nodeId}/${p.rev}-${p.kind}`;
  await cf('PUT', `/accounts/${A}/r2/buckets/findnow-photos/objects/${encodeURIComponent(k)}`, new Uint8Array(Buffer.from(p.b64, 'base64')), { 'Content-Type': p.kind === 'cutout' ? 'image/png' : 'image/jpeg' });
  if (++n % 20 === 0) console.log('photos', n);
}
console.log('photos', n, 'done');
