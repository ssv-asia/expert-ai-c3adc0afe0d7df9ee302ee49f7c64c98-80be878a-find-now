// Deploys the Find Now API to Cloudflare: D1 database, R2 bucket, Worker, workers.dev route and custom domain.
//   CF_ACCOUNT_ID=... CF_ZONE_ID=... [CF_API_TOKEN=...] [SEED_KEY=...] node deploy.mjs
// The token needs: Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit (account), Workers Routes + DNS Edit (zone).
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const A = process.env.CF_ACCOUNT_ID;
const Z = process.env.CF_ZONE_ID;
const HOST = process.env.API_HOST || 'findapi.ssv.asia';
const NAME = 'findnow-api', DB_NAME = 'findnow', BUCKET = 'findnow-photos';
if (!A || !Z) throw new Error('Set CF_ACCOUNT_ID and CF_ZONE_ID');
const B = 'https://api.cloudflare.com/client/v4';
const headers = process.env.CF_API_TOKEN ? { Authorization: `Bearer ${process.env.CF_API_TOKEN}` } : {};

async function cf(method, path, body, extra = {}) {
  const res = await fetch(B + path, { method, headers: { ...headers, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!j.success) throw new Error(`${method} ${path}: ${JSON.stringify(j.errors ?? j)}`);
  return j.result;
}

const dbs = await cf('GET', `/accounts/${A}/d1/database?name=${DB_NAME}`);
let db = dbs.find((d) => d.name === DB_NAME);
if (!db) db = await cf('POST', `/accounts/${A}/d1/database`, { name: DB_NAME });
console.log('d1', db.uuid);

const buckets = (await cf('GET', `/accounts/${A}/r2/buckets`)).buckets;
if (!buckets.some((b) => b.name === BUCKET)) await cf('POST', `/accounts/${A}/r2/buckets`, { name: BUCKET });
console.log('r2', BUCKET);

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
await cf('POST', `/accounts/${A}/d1/database/${db.uuid}/query`, { sql: schema });
// Older databases predate the per-library byte counter.
await cf('POST', `/accounts/${A}/d1/database/${db.uuid}/query`, { sql: 'ALTER TABLE libraries ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0' }).catch((e) => { if (!/duplicate column/i.test(e.message)) throw e; });
console.log('schema applied');

let seedKey = process.env.SEED_KEY;
const keyFile = new URL('./.seed-key', import.meta.url);
if (!seedKey && existsSync(keyFile)) seedKey = readFileSync(keyFile, 'utf8').trim();
if (!seedKey) { seedKey = randomBytes(24).toString('hex'); writeFileSync(keyFile, seedKey); }

const form = new FormData();
form.append('metadata', JSON.stringify({
  main_module: 'worker.js',
  compatibility_date: '2025-01-01',
  bindings: [
    { type: 'd1', name: 'DB', id: db.uuid },
    { type: 'r2_bucket', name: 'PHOTOS', bucket_name: BUCKET },
    { type: 'secret_text', name: 'SEED_KEY', text: seedKey },
    // Where members sign in: Ghost's own public email-code endpoints (the Expert AI membership site).
    { type: 'plain_text', name: 'GHOST_URL', text: process.env.GHOST_URL || 'https://ssv.asia' },
  ],
  keep_bindings: [],
}));
form.append('worker.js', new Blob([readFileSync(new URL('./worker.js', import.meta.url))], { type: 'application/javascript+module' }), 'worker.js');
await cf('PUT', `/accounts/${A}/workers/scripts/${NAME}`, form);
console.log('worker uploaded');
await cf('POST', `/accounts/${A}/workers/scripts/${NAME}/subdomain`, { enabled: true }).catch((e) => console.log('workers.dev:', e.message));
try {
  await cf('PUT', `/accounts/${A}/workers/domains`, { hostname: HOST, service: NAME, zone_id: Z, environment: 'production' });
  console.log('custom domain', HOST);
} catch (e) { console.log('custom domain failed:', e.message); }
