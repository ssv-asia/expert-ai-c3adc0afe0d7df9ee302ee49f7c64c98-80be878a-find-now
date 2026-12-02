// Find Now API: accounts, per-record sync and photo storage.
// Cloudflare Worker + D1 (SQL) + R2 (photos). No third-party services, no email sent.
const ALLOWED = [/^https:\/\/find\.ssv\.asia$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const SESSION_MS = 90 * 24 * 3600 * 1000;
const MAX_PHOTO = 4 * 1024 * 1024;
const enc = new TextEncoder();

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// The browser stretches the password (PBKDF2, 310k rounds, salted with the email) and sends only that 64-hex key.
// The server stores a salted SHA-256 of the key, which is cheap enough for any Workers CPU limit.
const KEY_RE = /^[0-9a-f]{64}$/;
const hashKey = (key, salt) => sha256(`${salt}:${key}`);
const keyOf = (b, field = 'key') => { const k = String(b[field] || ''); if (!KEY_RE.test(k)) throw new HttpError(400, 'Update the app and try again.'); return k; };
const safeEq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

function cors(req) {
  const o = req.headers.get('Origin');
  const h = { 'Vary': 'Origin' };
  if (o && ALLOWED.some((r) => r.test(o))) {
    h['Access-Control-Allow-Origin'] = o;
    h['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, X-Seed-Key';
    h['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
const json = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req) } });

async function throttle(env, key, max, windowMs) {
  const now = Date.now();
  const row = await env.DB.prepare('SELECT n, ts FROM attempts WHERE k = ?').bind(key).first();
  if (row && now - row.ts < windowMs) {
    if (row.n >= max) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    await env.DB.prepare('UPDATE attempts SET n = n + 1 WHERE k = ?').bind(key).run();
  } else {
    await env.DB.prepare('INSERT OR REPLACE INTO attempts(k, n, ts) VALUES (?, 1, ?)').bind(key, now).run();
  }
}

async function newSession(env, userId) {
  const token = rand(32);
  const now = Date.now();
  await env.DB.prepare('INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), userId, now, now + SESSION_MS).run();
  return token;
}

async function auth(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || '');
  if (!m) throw new HttpError(401, 'Please sign in.');
  const row = await env.DB.prepare(
    'SELECT u.id, u.email, u.name, u.demo FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
  ).bind(await sha256(m[1]), Date.now()).first();
  if (!row) throw new HttpError(401, 'Your session has ended. Please sign in again.');
  return { ...row, tokenHash: await sha256(m[1]) };
}

const canWrite = (user, req, env) => !user.demo || (env.SEED_KEY && req.headers.get('X-Seed-Key') === env.SEED_KEY);

async function membership(env, userId, libId) {
  const row = await env.DB.prepare('SELECT role FROM members WHERE library_id = ? AND user_id = ?').bind(libId, userId).first();
  if (!row) throw new HttpError(403, 'You are not a member of this library.');
  return row.role;
}

async function libraryList(env, userId) {
  const { results } = await env.DB.prepare(
    `SELECT l.id, l.name, m.role, CASE WHEN m.role = 'owner' THEN l.invite END AS invite,
            (SELECT COUNT(*) FROM members x WHERE x.library_id = l.id) AS members
     FROM members m JOIN libraries l ON l.id = m.library_id WHERE m.user_id = ? ORDER BY m.joined_at`,
  ).bind(userId).all();
  return results;
}

const userView = (u) => ({ id: u.id, email: u.email, name: u.name, demo: !!u.demo });
const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function createLibrary(env, ownerId, name) {
  const id = crypto.randomUUID();
  const now = Date.now();
  const invite = rand(6).toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO libraries(id, name, owner_id, invite, seq, created_at) VALUES (?, ?, ?, ?, 0, ?)').bind(id, name, ownerId, invite, now),
    env.DB.prepare("INSERT INTO members(library_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)").bind(id, ownerId, now),
  ]);
  return id;
}

async function route(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const ip = req.headers.get('CF-Connecting-IP') || 'ip';

  if (path === '/' || path === '/health') return json(req, { ok: true, service: 'find-now' });

  if (path === '/auth/signup' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = cleanEmail(b.email);
    const name = String(b.name || '').trim().slice(0, 40) || email.split('@')[0];
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address.');
    const key = keyOf(b);
    await throttle(env, `signup:${ip}`, 10, 24 * 3600 * 1000);
    if (await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) throw new HttpError(409, 'There is already an account with this email. Sign in instead.');
    const id = crypto.randomUUID();
    const salt = rand(16);
        await env.DB.prepare('INSERT INTO users(id, email, name, salt, hash, iters, demo, created_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?)')
      .bind(id, email, name, salt, await hashKey(key, salt), Date.now()).run();
    await createLibrary(env, id, `${name}'s library`);
    const token = await newSession(env, id);
    return json(req, { token, user: { id, email, name, demo: false }, libraries: await libraryList(env, id) }, 201);
  }

  if (path === '/auth/login' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = cleanEmail(b.email);
    await throttle(env, `login:${email}:${ip}`, 8, 15 * 60 * 1000);
    const key = keyOf(b);
    const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    // Same work and same message whether or not the account exists.
    const got = await hashKey(key, u?.salt ?? 'x'.repeat(22));
    if (!u || !safeEq(got, u.hash)) throw new HttpError(401, 'Email or password is not right.');
    await env.DB.prepare('DELETE FROM attempts WHERE k = ?').bind(`login:${email}:${ip}`).run();
    const token = await newSession(env, u.id);
    return json(req, { token, user: userView(u), libraries: await libraryList(env, u.id) });
  }

  // Everything below needs a session.
  const user = await auth(req, env);

  if (path === '/auth/logout' && req.method === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash).run();
    return json(req, { ok: true });
  }
  if (path === '/me' && req.method === 'GET') return json(req, { user: userView(user), libraries: await libraryList(env, user.id) });

  if (path === '/me' && req.method === 'DELETE') {
    if (user.demo) throw new HttpError(403, 'The demo account cannot be deleted.');
    const libs = await env.DB.prepare("SELECT library_id FROM members WHERE user_id = ? AND role = 'owner'").bind(user.id).all();
    for (const { library_id } of libs.results) await deleteLibrary(env, library_id);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM members WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
    ]);
    return json(req, { ok: true });
  }

  if (path === '/auth/password' && req.method === 'POST') {
    if (user.demo) throw new HttpError(403, 'The demo password cannot be changed.');
    const b = await req.json().catch(() => ({}));
    const next = keyOf(b, 'next');
    const current = keyOf(b, 'current');
    await throttle(env, `pw:${user.id}`, 8, 15 * 60 * 1000);
    const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
    if (!safeEq(await hashKey(current, u.salt), u.hash)) throw new HttpError(401, 'Your current password is not right.');
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET salt = ?, hash = ?, iters = 1 WHERE id = ?').bind(salt, await hashKey(next, salt), user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, user.tokenHash),
    ]);
    return json(req, { ok: true });
  }

  if (path === '/lib/join' && req.method === 'POST') {
    if (user.demo) throw new HttpError(403, 'The demo account cannot join libraries.');
    const b = await req.json().catch(() => ({}));
    await throttle(env, `join:${user.id}`, 10, 15 * 60 * 1000);
    const lib = await env.DB.prepare('SELECT id, name FROM libraries WHERE invite = ?').bind(String(b.code || '').trim().toUpperCase()).first();
    if (!lib) throw new HttpError(404, 'That invite code is not valid.');
    await env.DB.prepare("INSERT OR IGNORE INTO members(library_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)").bind(lib.id, user.id, Date.now()).run();
    return json(req, { library: lib, libraries: await libraryList(env, user.id) });
  }

  let m = /^\/lib\/([0-9a-f-]{36})\/(push|pull|invite|leave|members)$/.exec(path);
  if (m) {
    const [, libId, op] = m;
    const role = await membership(env, user.id, libId);

    if (op === 'pull' && req.method === 'GET') {
      const since = Math.max(0, Number(url.searchParams.get('since')) || 0);
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 300));
      const { results } = await env.DB.prepare('SELECT key, v, seq, deleted, data FROM records WHERE library_id = ? AND seq > ? ORDER BY seq LIMIT ?').bind(libId, since, limit + 1).all();
      const more = results.length > limit;
      const rows = more ? results.slice(0, limit) : results;
      const lib = await env.DB.prepare('SELECT seq FROM libraries WHERE id = ?').bind(libId).first();
      return json(req, { records: rows, seq: rows.length ? rows[rows.length - 1].seq : since, head: lib?.seq ?? 0, more });
    }

    if (op === 'push' && req.method === 'POST') {
      if (!canWrite(user, req, env)) throw new HttpError(403, 'The demo library is read-only. Your changes stay on this device.');
      const b = await req.json().catch(() => ({}));
      const recs = Array.isArray(b.records) ? b.records.slice(0, 200) : [];
      if (!recs.length) return json(req, { accepted: 0 });
      const bump = await env.DB.prepare('UPDATE libraries SET seq = seq + ? WHERE id = ? RETURNING seq').bind(recs.length, libId).first();
      let seq = bump.seq - recs.length;
      const stmts = [];
      for (const r of recs) {
        if (typeof r.key !== 'string' || !/^[a-z]:[0-9a-zA-Z-]{1,64}$/.test(r.key) || !Number.isFinite(r.v)) continue;
        const data = r.deleted ? null : JSON.stringify(r.data ?? {});
        if (data && data.length > 20000) continue;
        seq += 1;
        stmts.push(
          env.DB.prepare(
            `INSERT INTO records(library_id, key, v, seq, deleted, data) VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(library_id, key) DO UPDATE SET v = excluded.v, seq = excluded.seq, deleted = excluded.deleted, data = excluded.data
             WHERE excluded.v >= records.v`,
          ).bind(libId, r.key, Math.floor(r.v), seq, r.deleted ? 1 : 0, data),
        );
      }
      if (stmts.length) await env.DB.batch(stmts);
      return json(req, { accepted: stmts.length });
    }

    if (op === 'invite' && req.method === 'POST') {
      if (role !== 'owner') throw new HttpError(403, 'Only the owner can change the invite code.');
      const code = rand(6).toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8);
      await env.DB.prepare('UPDATE libraries SET invite = ? WHERE id = ?').bind(code, libId).run();
      return json(req, { invite: code });
    }

    if (op === 'leave' && req.method === 'POST') {
      if (role === 'owner') throw new HttpError(400, 'The owner cannot leave. Delete the account or hand the library over first.');
      await env.DB.prepare('DELETE FROM members WHERE library_id = ? AND user_id = ?').bind(libId, user.id).run();
      return json(req, { ok: true, libraries: await libraryList(env, user.id) });
    }

    if (op === 'members' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT u.name, m.role, m.joined_at FROM members m JOIN users u ON u.id = m.user_id WHERE m.library_id = ? ORDER BY m.joined_at').bind(libId).all();
      return json(req, { members: results });
    }
  }

  m = /^\/lib\/([0-9a-f-]{36})\/photo\/([0-9a-zA-Z-]{1,64})\/([0-9a-zA-Z_-]{1,32})\/(photo|cutout)$/.exec(path);
  if (m) {
    const [, libId, nodeId, rev, kind] = m;
    await membership(env, user.id, libId);
    const key = `${libId}/${nodeId}/${rev}-${kind}`;
    if (req.method === 'PUT') {
      if (!canWrite(user, req, env)) throw new HttpError(403, 'The demo library is read-only.');
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX_PHOTO) throw new HttpError(413, 'That photo is too large.');
      if (!body.byteLength) throw new HttpError(400, 'Empty photo.');
      await env.PHOTOS.put(key, body, { httpMetadata: { contentType: kind === 'cutout' ? 'image/png' : 'image/jpeg' } });
      return json(req, { ok: true });
    }
    if (req.method === 'GET') {
      const obj = await env.PHOTOS.get(key);
      if (!obj) throw new HttpError(404, 'No such photo.');
      return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable', ...cors(req) } });
    }
  }

  throw new HttpError(404, 'Not found.');
}

async function deleteLibrary(env, libId) {
  let cursor;
  do {
    const list = await env.PHOTOS.list({ prefix: `${libId}/`, cursor, limit: 500 });
    if (list.objects.length) await env.PHOTOS.delete(list.objects.map((o) => o.key));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM records WHERE library_id = ?').bind(libId),
    env.DB.prepare('DELETE FROM members WHERE library_id = ?').bind(libId),
    env.DB.prepare('DELETE FROM libraries WHERE id = ?').bind(libId),
  ]);
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    try {
      return await route(req, env);
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
      console.error('unhandled', e && e.stack || e);
      return json(req, { error: 'Something went wrong on our side. Please try again.' }, 500);
    }
  },
};
