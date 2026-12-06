// Accounts and sync (web). Local-first: the app works fully without an account. Signing in uploads what is on this
// device and keeps every signed-in device (and everyone you invite) in step, one record at a time.
//
//  - Records: node (with tags, field values and photo revisions), person, field definition, event.
//  - Each record is hashed; we remember the hash of what the server last had (sync_state). A different hash means
//    "changed here", so it is pushed with a new version stamp. The server keeps the newest stamp (last write wins).
//  - Pull asks for everything after the last sequence number we saw and applies what differs from our state.
//  - Photos are separate files in R2, named by a random revision that travels inside the node record.
import { purgeDemoData } from './demo.web';
import { addPerson, listPeople, setMeId } from '@/db/activity';
import { getDb, notifyDataChanged, subscribeData } from '@/db';
import { deleteNode, getAllNodes, updateNode, wipeAll } from '@/db/nodes';
import { idbGet } from './idb';
import { deletePhotoFile, readPhotoBase64, saveBlobPhoto } from './photos';
import { SIGNED_OUT, type AccountState, type AccountUser, type LibraryInfo, type Member } from './account-types';

export const accountSupported = true;

const DEFAULT_API = 'https://findapi.ssv.asia';
const LOCAL_API = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const KEY_ACCOUNT = 'findnow.account';
const KEY_API = 'findnow.api';

// ---------- small storage / state helpers ----------
const ls = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } },
};

function apiBase(): string {
  try {
    const q = new URLSearchParams(location.search).get('api');
    if (q && LOCAL_API.test(q)) ls.set(KEY_API, q); // only ever honoured for a server on this machine
    const s = ls.get(KEY_API);
    if (s && LOCAL_API.test(s)) return s;
  } catch { /* ignore */ }
  return DEFAULT_API;
}

const API_BASE = apiBase(); // read once at start: the router may rewrite the address bar later

type Stored = { token: string; user: AccountUser; libraries: LibraryInfo[]; libraryId: string | null; lastSyncAt: number | null };
function readStored(): Stored | null {
  try { const raw = ls.get(KEY_ACCOUNT); return raw ? (JSON.parse(raw) as Stored) : null; } catch { return null; }
}
let stored: Stored | null = readStored();

let state: AccountState = stored
  ? { ...SIGNED_OUT, user: stored.user, libraries: stored.libraries, libraryId: stored.libraryId, lastSyncAt: stored.lastSyncAt }
  : SIGNED_OUT;
const subs = new Set<() => void>();
function setState(p: Partial<AccountState>) {
  state = { ...state, ...p };
  subs.forEach((s) => s());
}
function persist() {
  if (!stored) { ls.set(KEY_ACCOUNT, null); return; }
  stored = { ...stored, user: state.user ?? stored.user, libraries: state.libraries, libraryId: state.libraryId, lastSyncAt: state.lastSyncAt };
  ls.set(KEY_ACCOUNT, JSON.stringify(stored));
}
export const getAccountState = () => state;
export const subscribeAccount = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };

// ---------- network ----------
class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

async function api<T = any>(method: string, path: string, body?: unknown, opts: { token?: string | null; raw?: ArrayBuffer | Blob; seed?: string } = {}): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 45000);
  const token = opts.token === undefined ? stored?.token : opts.token;
  try {
    const res = await fetch(API_BASE + path, {
      method,
      signal: ctl.signal,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.seed ? { 'X-Seed-Key': opts.seed } : {}),
      },
      body: opts.raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    if (!res.ok) {
      let msg = `Request failed (${res.status}).`;
      try { msg = (await res.json()).error ?? msg; } catch { /* not json */ }
      if (res.status === 401 && stored && path !== '/auth/login') await expireSession();
      throw new ApiError(res.status, msg);
    }
    const ct = res.headers.get('content-type') || '';
    return (ct.includes('json') ? await res.json() : await res.blob()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, 'Could not reach Boxy online. Check your connection; your data is safe on this device.');
  } finally {
    clearTimeout(timer);
  }
}

async function expireSession() {
  stored = null;
  persist();
  setState({ ...SIGNED_OUT, error: 'Your session ended. Sign in again to keep syncing. Everything is still on this device.' });
  await clearSyncMemory();
}

async function clearSyncMemory() {
  const db = await getDb();
  await db.runAsync('DELETE FROM sync_state');
  await db.runAsync('UPDATE events SET synced = 0');
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && k.startsWith('findnow.seq.')) localStorage.removeItem(k);
  }
}

// ---------- records ----------
type Rec = { key: string; v: number; deleted?: boolean; data?: any };
type St = { key: string; hash: string | null; v: number; photo_uri: string | null; cutout_uri: string | null; photo_rev: string | null; cutout_rev: string | null };

function hashStr(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const sortedObj = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const canonNode = (o: any) => ({
  id: o.id, parent_id: o.parent_id ?? null, kind: o.kind, name: o.name ?? '', notes: o.notes ?? null, qty: o.qty ?? 1, sort: o.sort ?? 0,
  created_at: o.created_at, updated_at: o.updated_at, deleted_at: o.deleted_at ?? null, code: o.code ?? null, status: o.status ?? 'active',
  last_seen_at: o.last_seen_at ?? null, last_seen_by: o.last_seen_by ?? null, expires_at: o.expires_at ?? null,
  color: o.color ?? null, lent_to: o.lent_to ?? null, lent_at: o.lent_at ?? null, lent_due: o.lent_due ?? null,
  tags: [...(o.tags ?? [])].sort(), fields: sortedObj(o.fields ?? {}), photo_rev: o.photo_rev ?? null, cutout_rev: o.cutout_rev ?? null,
});
const canonPerson = (o: any) => ({ id: o.id, name: o.name, color: o.color, created_at: o.created_at });
const canonField = (o: any) => ({ id: o.id, root_id: o.root_id, name: o.name, type: o.type, sort: o.sort ?? 0 });
const canonEvent = (o: any) => ({ id: o.id, node_id: o.node_id, type: o.type, person_id: o.person_id ?? null, at: o.at, detail: o.detail ?? null });
const h = (o: unknown) => hashStr(JSON.stringify(o));

const blankSt = (key: string): St => ({ key, hash: null, v: 0, photo_uri: null, cutout_uri: null, photo_rev: null, cutout_rev: null });
const newRev = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

type Upload = (nodeId: string, uri: string, kind: 'photo' | 'cutout', rev: string) => Promise<void>;
type Pending = { rec: Rec; st: St | null; ev?: string; stale?: { nodeId: string; rev: string; kind: 'photo' | 'cutout' }[] };

/** Work out what changed on this device. `upload` sends one photo file; it is only called for new photos. */
async function buildPushSet(upload: Upload, onNote?: (n: string) => void): Promise<Pending[]> {
  const db = await getDb();
  const stRows = await db.getAllAsync<St>('SELECT * FROM sync_state');
  const st = new Map(stRows.map((r) => [r.key, r]));
  const nodes = await db.getAllAsync<any>('SELECT * FROM nodes');
  const tags = new Map<string, string[]>();
  for (const t of await db.getAllAsync<{ node_id: string; tag: string }>('SELECT node_id, tag FROM tags')) {
    const a = tags.get(t.node_id); if (a) a.push(t.tag); else tags.set(t.node_id, [t.tag]);
  }
  const vals = new Map<string, Record<string, string>>();
  for (const f of await db.getAllAsync<{ node_id: string; field_id: string; value: string | null }>('SELECT node_id, field_id, value FROM field_values')) {
    if (f.value === null) continue;
    const o = vals.get(f.node_id) ?? {}; o[f.field_id] = f.value; vals.set(f.node_id, o);
  }
  const out: Pending[] = [];
  const seen = new Set<string>();
  const now = Date.now();
  let photoCount = 0;
  const totalPhotos = nodes.filter((n) => n.photo_uri && n.photo_uri !== st.get('n:' + n.id)?.photo_uri).length;
  for (const n of nodes) {
    const key = 'n:' + n.id;
    seen.add(key);
    const s = st.get(key) ?? blankSt(key);
    let { photo_rev, cutout_rev } = s;
    const stale: NonNullable<Pending['stale']> = [];
    if ((n.photo_uri ?? null) !== (s.photo_uri ?? null)) {
      if (s.photo_rev) stale.push({ nodeId: n.id, rev: s.photo_rev, kind: 'photo' });
      if (n.photo_uri) {
        photo_rev = newRev();
        onNote?.(`Uploading photos ${++photoCount}/${totalPhotos}`);
        await upload(n.id, n.photo_uri, 'photo', photo_rev);
      } else photo_rev = null;
    }
    if ((n.cutout_uri ?? null) !== (s.cutout_uri ?? null)) {
      if (s.cutout_rev) stale.push({ nodeId: n.id, rev: s.cutout_rev, kind: 'cutout' });
      if (n.cutout_uri) {
        cutout_rev = newRev();
        await upload(n.id, n.cutout_uri, 'cutout', cutout_rev);
      } else cutout_rev = null;
    }
    const data = canonNode({ ...n, tags: tags.get(n.id), fields: vals.get(n.id), photo_rev, cutout_rev });
    const hash = h(data);
    if (hash !== s.hash) out.push({ rec: { key, v: now, data }, st: { key, hash, v: now, photo_uri: n.photo_uri ?? null, cutout_uri: n.cutout_uri ?? null, photo_rev, cutout_rev }, stale });
  }
  for (const p of await db.getAllAsync<any>('SELECT * FROM people')) {
    const key = 'p:' + p.id; seen.add(key);
    const data = canonPerson(p), hash = h(data);
    if (hash !== st.get(key)?.hash) out.push({ rec: { key, v: now, data }, st: { ...blankSt(key), hash, v: now } });
  }
  for (const f of await db.getAllAsync<any>('SELECT * FROM field_defs')) {
    const key = 'f:' + f.id; seen.add(key);
    const data = canonField(f), hash = h(data);
    if (hash !== st.get(key)?.hash) out.push({ rec: { key, v: now, data }, st: { ...blankSt(key), hash, v: now } });
  }
  // Removed here since the last sync -> tell everyone else.
  for (const s of stRows) {
    if (!/^[npf]:/.test(s.key) || seen.has(s.key)) continue;
    out.push({ rec: { key: s.key, v: now, deleted: true }, st: null });
  }
  for (const e of await db.getAllAsync<any>('SELECT * FROM events WHERE synced = 0 ORDER BY at LIMIT 5000')) {
    out.push({ rec: { key: 'e:' + e.id, v: e.at, data: canonEvent(e) }, st: null, ev: e.id });
  }
  return out;
}

async function commitPending(items: Pending[]) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const p of items) {
      if (p.st) {
        await db.runAsync(
          'INSERT OR REPLACE INTO sync_state(key, hash, v, photo_uri, cutout_uri, photo_rev, cutout_rev) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [p.st.key, p.st.hash, p.st.v, p.st.photo_uri, p.st.cutout_uri, p.st.photo_rev, p.st.cutout_rev],
        );
      } else if (p.rec.deleted) await db.runAsync('DELETE FROM sync_state WHERE key = ?', [p.rec.key]);
      if (p.ev) await db.runAsync('UPDATE events SET synced = 1 WHERE id = ?', [p.ev]);
    }
  });
}

async function uploadPhoto(libId: string, nodeId: string, uri: string, kind: 'photo' | 'cutout', rev: string) {
  const blob = await idbGet<Blob>('photos', uri);
  if (!blob) return; // the file is gone locally; the record still goes up without a picture
  await api('PUT', `/lib/${libId}/photo/${nodeId}/${rev}/${kind}`, undefined, { raw: await blob.arrayBuffer(), seed: seedKey ?? undefined });
}
let seedKey: string | null = null;

async function push(libId: string): Promise<number> {
  const items = await buildPushSet((id, uri, kind, rev) => uploadPhoto(libId, id, uri, kind, rev), (n) => setState({ note: n }));
  for (let i = 0; i < items.length; i += 100) {
    const chunk = items.slice(i, i + 100);
    await api('POST', `/lib/${libId}/push`, { records: chunk.map((c) => c.rec) }, { seed: seedKey ?? undefined });
    await commitPending(chunk);
    // A replaced photo is dead weight on the server (and counts against the free storage), so remove it.
    for (const c of chunk) for (const o of c.stale ?? []) await api('DELETE', `/lib/${libId}/photo/${o.nodeId}/${o.rev}/${o.kind}`).catch(() => {});
  }
  return items.length;
}

// ---------- pull ----------
const cursorKey = (libId: string) => `findnow.seq.${libId}`;
const getCursor = (libId: string) => Number(ls.get(cursorKey(libId))) || 0;

async function fetchPhoto(libId: string, nodeId: string, rev: string, kind: 'photo' | 'cutout'): Promise<string | null> {
  try {
    const blob = await api<Blob>('GET', `/lib/${libId}/photo/${nodeId}/${rev}/${kind}`);
    const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    const png = head[0] === 0x89 && head[1] === 0x50;
    return await saveBlobPhoto(png ? new Blob([blob], { type: 'image/png' }) : new Blob([blob], { type: 'image/jpeg' }), png ? 'png' : 'jpg');
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function applyBatch(libId: string, recs: { key: string; deleted: number; data: string | null }[]): Promise<number> {
  const db = await getDb();
  const st = new Map((await db.getAllAsync<St>('SELECT * FROM sync_state')).map((r) => [r.key, r]));
  type Job = { key: string; deleted: boolean; data: any; hash: string; photo?: string | null; cutout?: string | null; needPhoto: boolean; needCutout: boolean };
  const jobs: Job[] = [];
  for (const r of recs) {
    const kind = r.key[0];
    if (r.deleted || !r.data) { if (kind !== 'e' && st.has(r.key) || kind === 'n') jobs.push({ key: r.key, deleted: true, data: null, hash: '', needPhoto: false, needCutout: false }); continue; }
    let data: any;
    try { data = JSON.parse(r.data); } catch { continue; }
    if (kind === 'e') { jobs.push({ key: r.key, deleted: false, data, hash: '', needPhoto: false, needCutout: false }); continue; }
    const canon: any = kind === 'n' ? canonNode(data) : kind === 'p' ? canonPerson(data) : kind === 'f' ? canonField(data) : null;
    if (!canon) continue;
    const hash = h(canon);
    const cur = st.get(r.key);
    if (cur?.hash === hash) continue; // our own echo, or no change
    jobs.push({
      key: r.key, deleted: false, data: canon, hash,
      needPhoto: kind === 'n' && !!canon.photo_rev && canon.photo_rev !== cur?.photo_rev,
      needCutout: kind === 'n' && !!canon.cutout_rev && canon.cutout_rev !== cur?.cutout_rev,
    });
  }
  if (!jobs.length) return 0;
  // Photos first, a few at a time, so the database work below is one quick transaction.
  const pics = jobs.filter((j) => j.needPhoto || j.needCutout);
  let done = 0;
  await pool(pics, 6, async (j) => {
    const id = j.data.id as string;
    if (j.needPhoto) j.photo = await fetchPhoto(libId, id, j.data.photo_rev, 'photo');
    if (j.needCutout) j.cutout = await fetchPhoto(libId, id, j.data.cutout_rev, 'cutout');
    setState({ note: `Downloading photos ${++done}/${pics.length}` });
  });
  const stale: (string | null)[] = [];
  await db.withTransactionAsync(async () => {
    for (const j of jobs) {
      const kind = j.key[0], id = j.key.slice(2);
      if (kind === 'e') {
        const e = j.data;
        await db.runAsync('INSERT OR IGNORE INTO events(id, node_id, type, person_id, at, detail, synced) VALUES (?, ?, ?, ?, ?, ?, 1)', [e.id, e.node_id, e.type, e.person_id ?? null, e.at, e.detail ?? null]);
      } else if (kind === 'n') {
        const row = await db.getFirstAsync<{ photo_uri: string | null; cutout_uri: string | null }>('SELECT photo_uri, cutout_uri FROM nodes WHERE id = ?', [id]);
        if (j.deleted) {
          stale.push(row?.photo_uri ?? null, row?.cutout_uri ?? null);
          await db.runAsync('DELETE FROM tags WHERE node_id = ?', [id]);
          await db.runAsync('DELETE FROM field_values WHERE node_id = ?', [id]);
          await db.runAsync('DELETE FROM nodes WHERE id = ?', [id]);
          await db.runAsync('DELETE FROM sync_state WHERE key = ?', [j.key]);
          continue;
        }
        const d = j.data;
        const photoUri = d.photo_rev ? (j.needPhoto ? (j.photo ?? row?.photo_uri ?? null) : (row?.photo_uri ?? null)) : null;
        const cutoutUri = d.cutout_rev ? (j.needCutout ? (j.cutout ?? row?.cutout_uri ?? null) : (row?.cutout_uri ?? null)) : null;
        if (row?.photo_uri && row.photo_uri !== photoUri) stale.push(row.photo_uri);
        if (row?.cutout_uri && row.cutout_uri !== cutoutUri) stale.push(row.cutout_uri);
        await db.runAsync(
          `INSERT OR REPLACE INTO nodes(id, parent_id, kind, name, notes, photo_uri, cutout_uri, qty, sort, created_at, updated_at, deleted_at, code, status, last_seen_at, last_seen_by, expires_at, color, lent_to, lent_at, lent_due)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [d.id, d.parent_id, d.kind, d.name, d.notes, photoUri, cutoutUri, d.qty, d.sort, d.created_at, d.updated_at, d.deleted_at, d.code, d.status, d.last_seen_at, d.last_seen_by, d.expires_at, d.color ?? null, d.lent_to ?? null, d.lent_at ?? null, d.lent_due ?? null],
        );
        await db.runAsync('DELETE FROM tags WHERE node_id = ?', [id]);
        for (const t of d.tags) await db.runAsync('INSERT OR IGNORE INTO tags(node_id, tag) VALUES (?, ?)', [id, t]);
        await db.runAsync('DELETE FROM field_values WHERE node_id = ?', [id]);
        for (const [fid, v] of Object.entries(d.fields)) await db.runAsync('INSERT OR REPLACE INTO field_values(node_id, field_id, value) VALUES (?, ?, ?)', [id, fid, v as string]);
        await db.runAsync('INSERT OR REPLACE INTO sync_state(key, hash, v, photo_uri, cutout_uri, photo_rev, cutout_rev) VALUES (?, ?, ?, ?, ?, ?, ?)', [j.key, j.hash, Date.now(), photoUri, cutoutUri, d.photo_rev, d.cutout_rev]);
      } else if (kind === 'p') {
        if (j.deleted) { await db.runAsync('DELETE FROM people WHERE id = ?', [id]); await db.runAsync('DELETE FROM sync_state WHERE key = ?', [j.key]); continue; }
        const d = j.data;
        await db.runAsync('INSERT OR REPLACE INTO people(id, name, color, created_at) VALUES (?, ?, ?, ?)', [d.id, d.name, d.color, d.created_at]);
        await db.runAsync('INSERT OR REPLACE INTO sync_state(key, hash, v) VALUES (?, ?, ?)', [j.key, j.hash, Date.now()]);
      } else if (kind === 'f') {
        if (j.deleted) {
          await db.runAsync('DELETE FROM field_values WHERE field_id = ?', [id]);
          await db.runAsync('DELETE FROM field_defs WHERE id = ?', [id]);
          await db.runAsync('DELETE FROM sync_state WHERE key = ?', [j.key]);
          continue;
        }
        const d = j.data;
        await db.runAsync('INSERT OR REPLACE INTO field_defs(id, root_id, name, type, sort) VALUES (?, ?, ?, ?, ?)', [d.id, d.root_id, d.name, d.type, d.sort]);
        await db.runAsync('INSERT OR REPLACE INTO sync_state(key, hash, v) VALUES (?, ?, ?)', [j.key, j.hash, Date.now()]);
      }
    }
  });
  const still = new Set((await db.getAllAsync<{ u: string | null }>('SELECT photo_uri AS u FROM nodes UNION SELECT cutout_uri FROM nodes')).map((r) => r.u));
  for (const u of new Set(stale)) if (u && !still.has(u)) deletePhotoFile(u);
  return jobs.length;
}

async function pull(libId: string): Promise<number> {
  let since = getCursor(libId);
  let applied = 0;
  for (;;) {
    const r = await api<{ records: { key: string; deleted: number; data: string | null }[]; seq: number; more: boolean }>('GET', `/lib/${libId}/pull?since=${since}&limit=300`);
    if (!r.records.length) break;
    applied += await applyBatch(libId, r.records);
    since = r.seq;
    ls.set(cursorKey(libId), String(since));
    if (!r.more) break;
  }
  return applied;
}

// ---------- sync orchestration ----------
let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (!stored || !state.libraryId) return Promise.resolve();
  if (running) { again = true; return running; }
  const libId = state.libraryId;
  const demo = !!state.user?.demo;
  running = (async () => {
    setState({ syncing: true, error: null, note: null });
    try {
      if (!demo) await push(libId);
      const applied = await pull(libId);
      if (applied) notifyDataChanged();
      setState({ lastSyncAt: Date.now(), error: null });
      persist();
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      setState({ syncing: false, note: null });
      running = null;
      if (again) { again = false; setTimeout(() => { syncNow(); }, 500); }
    }
  })();
  return running;
}

let autoStarted = false;
export function startAutoSync() {
  if (autoStarted) return;
  autoStarted = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  subscribeData(() => {
    if (!stored) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { syncNow(); }, 1500);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  // Light polling (one cheap request) keeps free hosting limits far away; edits and focus sync right away anyway.
  setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) syncNow(); }, 5 * 60 * 1000);
  syncNow();
}

// ---------- account actions ----------
async function ensureMePerson(name: string) {
  const people = await listPeople();
  const mine = people.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (mine) setMeId(mine.id);
  else await addPerson(name); // addPerson makes it "me" when nobody is
  const after = (await listPeople()).find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (after) setMeId(after.id);
}

async function adopt(res: { token: string; user: AccountUser; libraries: LibraryInfo[] }, libraryId: string | null) {
  stored = { token: res.token, user: res.user, libraries: res.libraries, libraryId, lastSyncAt: null };
  setState({ user: res.user, libraries: res.libraries, libraryId, error: null, lastSyncAt: null });
  persist();
}

async function firstSync(name: string) {
  await clearSyncMemory();
  await syncNow();
  if (state.error) return;
  await ensureMePerson(name);
  await syncNow();
}

/** Step 1: email a six-digit code (Ghost, the Expert AI membership site, sends it). Existing members just sign in. */
export async function startSignIn(email: string, name = ''): Promise<{ nonce: string; email: string }> {
  const r = await api<{ nonce: string; email: string }>('POST', '/auth/start', { email, name }, { token: null });
  return { nonce: r.nonce, email: r.email };
}

/** Step 2: check the code, then bring this device and the account together. */
export async function finishSignIn(nonce: string, code: string) {
  const res = await api<{ token: string; user: AccountUser; libraries: LibraryInfo[] }>('POST', '/auth/verify', { nonce, code }, { token: null });
  if (res.user.demo) {
    await openDemoSession(res);
    return;
  }
  // Demo material must never follow someone into a real account: drop a demo session's copy or the sample library.
  if (state.user?.demo) { await wipeAll(); setMeId(null); await clearSyncMemory(); }
  else await purgeDemoData();
  const lib = res.libraries.find((l) => l.role === 'owner') ?? res.libraries[0];
  await adopt(res, lib?.id ?? null);
  await firstSync(res.user.name);
}

async function openDemoSession(res: { token: string; user: AccountUser; libraries: LibraryInfo[] }) {
  await wipeAll();
  setMeId(null);
  await clearSyncMemory();
  await adopt(res, res.libraries[0]?.id ?? null);
  await syncNow();
  if (state.error) throw new Error(state.error);
  const people = await listPeople();
  if (people[0]) setMeId(people[0].id);
}

/** One tap into the read-only demo library (replaces what is on this device until you leave it). */
export async function signInDemo() {
  const res = await api<{ token: string; user: AccountUser; libraries: LibraryInfo[] }>('POST', '/auth/demo', undefined, { token: null });
  await openDemoSession(res);
}

export async function signOut(opts: { wipe?: boolean } = {}) {
  try { if (stored) await api('POST', '/auth/logout'); } catch { /* offline: the server session simply expires */ }
  stored = null;
  persist();
  setState({ ...SIGNED_OUT });
  await clearSyncMemory();
  if (opts.wipe) { await wipeAll(); setMeId(null); }
  else notifyDataChanged();
}

export async function deleteAccount() {
  await api('DELETE', '/me');
  stored = null;
  persist();
  setState({ ...SIGNED_OUT });
  await clearSyncMemory();
}

async function refreshMe() {
  const me = await api<{ user: AccountUser; libraries: LibraryInfo[] }>('GET', '/me');
  setState({ user: me.user, libraries: me.libraries });
  persist();
  return me;
}

export async function joinLibrary(code: string) {
  const r = await api<{ library: { id: string; name: string }; libraries: LibraryInfo[] }>('POST', '/lib/join', { code });
  setState({ libraries: r.libraries, libraryId: r.library.id });
  persist();
  await firstSync(state.user?.name ?? 'Me');
}

export async function rotateInvite(): Promise<string> {
  if (!state.libraryId) throw new Error('No library selected.');
  const r = await api<{ invite: string }>('POST', `/lib/${state.libraryId}/invite`);
  await refreshMe();
  return r.invite;
}

export async function leaveLibrary() {
  if (!state.libraryId) return;
  const r = await api<{ libraries: LibraryInfo[] }>('POST', `/lib/${state.libraryId}/leave`);
  const own = r.libraries.find((l) => l.role === 'owner') ?? r.libraries[0] ?? null;
  setState({ libraries: r.libraries, libraryId: own?.id ?? null });
  persist();
  await wipeAll();
  await clearSyncMemory();
  await syncNow();
}

export async function listMembers(): Promise<Member[]> {
  if (!state.libraryId) return [];
  return (await api<{ members: Member[] }>('GET', `/lib/${state.libraryId}/members`)).members;
}

// ---------- test / seeding handle ----------
if (typeof window !== 'undefined') {
  (window as any).__seed = {
    sync: () => syncNow(),
    nodes: () => getAllNodes(),
    rename: (id: string, name: string) => updateNode(id, { name }),
    remove: (id: string) => deleteNode(id),
    replacePhoto: async (id: string) => {
      const rel = await saveBlobPhoto(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'jpg');
      await updateNode(id, { photo_uri: rel });
    },
    /** Everything this device has, as the records and photo files a library would hold (used to seed the demo). */
    async export() {
      const photos: { nodeId: string; rev: string; kind: string; b64: string }[] = [];
      const items = await buildPushSet(async (nodeId, uri, kind, rev) => {
        const b64 = await readPhotoBase64(uri);
        if (b64) photos.push({ nodeId, rev, kind, b64 });
      });
      return { records: items.map((i) => i.rec), photos };
    },
  };
}
