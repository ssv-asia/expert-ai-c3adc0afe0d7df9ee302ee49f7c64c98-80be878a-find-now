// Local API for development and tests: the real Worker on simulated D1 + R2.  node dev.mjs [port]
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { createHash, pbkdf2Sync } from 'node:crypto';

const port = Number(process.argv[2] || 8787);
const mf = new Miniflare({
  modules: true, script: readFileSync(new URL('./worker.js', import.meta.url), 'utf8'),
  d1Databases: { DB: 'dev' }, r2Buckets: ['PHOTOS'], bindings: { SEED_KEY: 'seedkey' }, compatibilityDate: '2025-01-01', port, host: '127.0.0.1',
});
const db = await mf.getD1Database('DB');
for (const s of readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').split(';').map((x) => x.trim()).filter(Boolean)) await db.exec(s.replace(/\s+/g, ' ') + ';');
// The demo account, exactly as production has it: read-only, password "finddemo".
const key = pbkdf2Sync('finddemo', 'findnow:demo@ssv.asia', 310000, 32, 'sha256').toString('hex');
const salt = 'demo-salt';
const DEMO_LIB = '00000000-0000-4000-8000-00000000d3a0';
await db.prepare("INSERT OR IGNORE INTO users(id,email,name,salt,hash,iters,demo,created_at) VALUES ('demo-user','demo@ssv.asia','Demo',?,?,1,1,0)").bind(salt, createHash('sha256').update(`${salt}:${key}`).digest('hex')).run();
await db.prepare("INSERT OR IGNORE INTO libraries(id,name,owner_id,invite,seq,created_at) VALUES (?,'Demo library','demo-user',NULL,0,0)").bind(DEMO_LIB).run();
await db.prepare("INSERT OR IGNORE INTO members(library_id,user_id,role,joined_at) VALUES (?,'demo-user','owner',0)").bind(DEMO_LIB).run();
await mf.ready;
console.log('api ready on', port);
