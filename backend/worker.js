// Boxy API: accounts, per-record sync and photo storage.
// Cloudflare Worker + D1 (SQL) + R2 (photos). No third-party services, no email sent.
const ALLOWED = [/^https:\/\/find\.ssv\.asia$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const SESSION_MS = 90 * 24 * 3600 * 1000;
const MAX_PHOTO = 3 * 1024 * 1024;
const enc = new TextEncoder();

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

const GHOST_DEFAULT = 'https://ssv.asia';
const DEMO_EMAIL = 'demo@ssv.asia';
const DEMO_CODE = '000000';
const LOGIN_TTL = 10 * 60 * 1000;

// Free-plan guard rails. Workers and D1 simply stop at their free limits; R2 is the one thing that could bill, so it is
// capped well under its free tier (10 GB stored, 1M writes a month).
const LIB_CAP = 300 * 1024 * 1024;
// Alpha testers get the "premium" allowance: a much larger photo quota per library (still inside the 8 GB service cap).
const PREMIUM_EMAILS = new Set(['samarvirdi@gmail.com', 'parminder.chaand@gmail.com']);
const PREMIUM_LIB_CAP = 2 * 1024 * 1024 * 1024;
const GLOBAL_CAP = 8 * 1024 * 1024 * 1024;
const OPS_CAP = 800000;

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

const userView = (u) => ({ id: u.id, email: u.email, name: u.name, demo: !!u.demo, premium: PREMIUM_EMAILS.has(String(u.email || '').toLowerCase()) });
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

async function ghostPost(env, url, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, redirect: 'manual' });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } finally { clearTimeout(timer); }
}
const ghostBase = (env) => String(env.GHOST_URL || GHOST_DEFAULT).replace(/\/$/, '');
async function ghostIntegrity(env) {
  const r = await fetch(`${ghostBase(env)}/members/api/integrity-token/`);
  if (!r.ok) throw new HttpError(502, 'Sign-in is temporarily unavailable. Please try again in a minute.');
  return r.text();
}

/** Ask Ghost (the Expert AI membership site) to email a six-digit code. Existing members get a sign-in code; new ones are signed up. */
async function ghostSendCode(env, email, name) {
  const base = ghostBase(env);
  const attempt = async (emailType) => {
    const integrityToken = await ghostIntegrity(env);
    return ghostPost(env, `${base}/members/api/send-magic-link/`, {
      email, emailType, requestSrc: 'portal', includeOTC: true, autoRedirect: false, redirect: `${base}/`, integrityToken,
      ...(emailType === 'signup' && name ? { name } : {}),
    });
  };
  let r;
  try {
    r = await attempt('signin');
    // Not a member yet: this sign-in is a sign-up, which also adds them to the Ghost members list.
    if (!r.ok && r.status >= 400 && r.status < 500 && r.status !== 429) r = await attempt('signup');
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'Could not send the email right now. Please try again.');
  }
  if (r.status === 429) throw new HttpError(429, 'Too many emails requested. Wait a few minutes and try again.');
  const ref = r.data?.otcRef || r.data?.otc_ref || r.data?.ref || r.data?.data?.otcRef;
  if (!r.ok || !ref) throw new HttpError(502, 'Could not send the email right now. Please try again.');
  return String(ref);
}

async function ghostVerifyCode(env, otcRef, code) {
  const base = ghostBase(env);
  let r;
  try {
    const integrityToken = await ghostIntegrity(env);
    r = await ghostPost(env, `${base}/members/api/verify-otc/`, { otc: code, otcRef, redirect: `${base}/`, integrityToken });
    const done = r.data?.redirectUrl || r.data?.redirect_url;
    if (r.ok && done) {
      try { const t = new URL(done); if (t.origin === new URL(base).origin) await fetch(t.toString(), { redirect: 'manual' }); } catch { /* completion is best effort */ }
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'Could not check the code right now. Please try again.');
  }
  if (!r.ok) throw new HttpError(401, 'That code is not right or has expired.');
}

/** The user for this email (created on first sign-in, with a library of their own) plus a fresh session. */
async function sessionFor(env, email, name) {
  let u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  let created = false;
  if (!u) {
    const id = crypto.randomUUID();
    const display = name || email.split('@')[0];
    await env.DB.prepare("INSERT INTO users(id, email, name, salt, hash, iters, demo, created_at) VALUES (?, ?, ?, '', '', 0, 0, ?)").bind(id, email, display, Date.now()).run();
    await createLibrary(env, id, `${display}'s library`);
    u = { id, email, name: display, demo: 0 };
    created = true;
  }
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()).run();
  const token = await newSession(env, u.id);
  return { token, user: userView(u), libraries: await libraryList(env, u.id), created };
}

async function bumpUsage(env, libId, bytes) {
  const month = new Date().toISOString().slice(0, 7);
  await env.DB.batch([
    env.DB.prepare('UPDATE libraries SET bytes = MAX(0, bytes + ?) WHERE id = ?').bind(bytes, libId),
    env.DB.prepare("INSERT INTO meta(k, v) VALUES ('bytes', MAX(0, ?)) ON CONFLICT(k) DO UPDATE SET v = MAX(0, v + ?)").bind(bytes, bytes),
    ...(bytes > 0 ? [env.DB.prepare('INSERT INTO meta(k, v) VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET v = v + 1').bind(`ops:${month}`)] : []),
  ]);
}

async function route(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const ip = req.headers.get('CF-Connecting-IP') || 'ip';

  if (path === '/' || path === '/health') return json(req, { ok: true, service: 'find-now' });

  if (path === '/auth/start' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = cleanEmail(b.email);
    if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Enter a valid email address.');
    await throttle(env, `start-ip:${ip}`, 12, 10 * 60 * 1000);
    await throttle(env, `start:${email}`, 4, 10 * 60 * 1000);
    const name = String(b.name || '').trim().slice(0, 40);
    await env.DB.prepare('DELETE FROM logins WHERE expires_at < ?').bind(Date.now()).run();
    let ref = 'demo-static';
    if (email !== DEMO_EMAIL) ref = await ghostSendCode(env, email, name);
    const nonce = rand(18);
    await env.DB.prepare('INSERT INTO logins(nonce, email, name, otc_ref, expires_at, tries) VALUES (?, ?, ?, ?, ?, 0)').bind(nonce, email, name, ref, Date.now() + LOGIN_TTL).run();
    return json(req, { ok: true, nonce, email, codeLength: 6, expiresIn: LOGIN_TTL / 1000 });
  }

  if (path === '/auth/verify' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const code = String(b.code || '').replace(/\s/g, '');
    if (!/^[0-9]{6}$/.test(code) || !b.nonce) throw new HttpError(400, 'Enter the six-digit code.');
    await throttle(env, `verify-ip:${ip}`, 30, 10 * 60 * 1000);
    const row = await env.DB.prepare('SELECT * FROM logins WHERE nonce = ?').bind(String(b.nonce)).first();
    if (!row || row.expires_at < Date.now()) throw new HttpError(410, 'This code expired. Ask for a new one.');
    if (row.tries >= 5) throw new HttpError(429, 'Too many wrong codes. Ask for a new one.');
    await env.DB.prepare('UPDATE logins SET tries = tries + 1 WHERE nonce = ?').bind(row.nonce).run();
    if (row.otc_ref === 'demo-static') {
      if (code !== DEMO_CODE) throw new HttpError(401, 'That code is not right.');
    } else {
      await ghostVerifyCode(env, row.otc_ref, code);
    }
    await env.DB.prepare('DELETE FROM logins WHERE nonce = ?').bind(row.nonce).run();
    const out = await sessionFor(env, row.email, row.name);
    return json(req, out, out.created ? 201 : 200);
  }

  // One tap into the read-only demo library (the same account as typing demo@ssv.asia with code 000000).
  if (path === '/auth/demo' && req.method === 'POST') {
    await throttle(env, `demo-ip:${ip}`, 60, 10 * 60 * 1000);
    const out = await sessionFor(env, DEMO_EMAIL, 'Demo');
    return json(req, out);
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
      const month = new Date().toISOString().slice(0, 7);
      const [lib, total, ops] = await Promise.all([
        env.DB.prepare('SELECT bytes FROM libraries WHERE id = ?').bind(libId).first(),
        env.DB.prepare("SELECT v FROM meta WHERE k = 'bytes'").first(),
        env.DB.prepare('SELECT v FROM meta WHERE k = ?').bind(`ops:${month}`).first(),
      ]);
      const cap = PREMIUM_EMAILS.has(String(user.email || '').toLowerCase()) ? PREMIUM_LIB_CAP : LIB_CAP;
      if ((lib?.bytes ?? 0) + body.byteLength > cap) throw new HttpError(413, `This library has reached its photo storage limit (${cap >= 1024 ** 3 ? cap / 1024 ** 3 + ' GB' : cap / 1024 ** 2 + ' MB'}).`);
      if ((total?.v ?? 0) + body.byteLength > GLOBAL_CAP || (ops?.v ?? 0) >= OPS_CAP) throw new HttpError(503, 'Photo uploads are paused for now to stay within the free service limits. Everything else keeps syncing.');
      const had = await env.PHOTOS.head(key);
      await env.PHOTOS.put(key, body, { httpMetadata: { contentType: kind === 'cutout' ? 'image/png' : 'image/jpeg' } });
      await bumpUsage(env, libId, body.byteLength - (had?.size ?? 0));
      return json(req, { ok: true });
    }
    if (req.method === 'DELETE') {
      if (!canWrite(user, req, env)) throw new HttpError(403, 'The demo library is read-only.');
      const had = await env.PHOTOS.head(key);
      if (had) { await env.PHOTOS.delete(key); await bumpUsage(env, libId, -had.size); }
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
  const used = await env.DB.prepare('SELECT bytes FROM libraries WHERE id = ?').bind(libId).first();
  if (used?.bytes) await env.DB.prepare("UPDATE meta SET v = MAX(0, v - ?) WHERE k = 'bytes'").bind(used.bytes).run();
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
