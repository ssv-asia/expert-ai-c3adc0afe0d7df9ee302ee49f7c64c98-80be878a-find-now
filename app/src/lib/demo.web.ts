// A ready-made "long-time user" library so anyone can see the app full: 4 areas, furniture, boxes and ~30 items
// with cut-outs, expiry dates, a lent tool, history and three people. The pictures are illustrations shipped with
// the app (public/demo), not anyone's real photos.
import * as Crypto from 'expo-crypto';

import { addPerson, listPeople, setMeId } from '@/db/activity';
import { getDb, notifyDataChanged } from '@/db';
import { createNode, wipeAll } from '@/db/nodes';
import { deletePhotoFile, saveBlobPhoto } from './photos';
import { setLastBackup } from './settings';

export const demoSupported = true;
const DEMO_KEY = 'findnow.demoIds';
function readDemoIds(): { nodes: string[]; people: string[] } | null {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY) ?? 'null'); } catch { return null; }
}
export function hasLocalDemo() { return !!readDemoIds(); }

/** Remove only what the demo loader added (the user's own entries stay), so demo items never mix into a real account. */
export async function purgeDemoData(): Promise<void> {
  const ids = readDemoIds();
  if (!ids) return;
  const db = await getDb();
  for (const id of ids.nodes) {
    const row = await db.getFirstAsync<{ photo_uri: string | null; cutout_uri: string | null }>('SELECT photo_uri, cutout_uri FROM nodes WHERE id = ?', [id]);
    if (row) { deletePhotoFile(row.photo_uri); deletePhotoFile(row.cutout_uri); }
    await db.runAsync('DELETE FROM tags WHERE node_id = ?', [id]);
    await db.runAsync('DELETE FROM events WHERE node_id = ?', [id]);
    await db.runAsync('DELETE FROM field_values WHERE node_id = ?', [id]);
    await db.runAsync('DELETE FROM nodes WHERE id = ?', [id]);
  }
  for (const id of ids.people) await db.runAsync('DELETE FROM people WHERE id = ?', [id]);
  try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
  setMeId(null);
  notifyDataChanged();
}
const BASE = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
const DAY = 86400000;

type Spec = {
  slug: string; kind: 'room' | 'furniture' | 'container' | 'item'; parent: string | null; name: string;
  tags?: string[]; qty?: number; created: number; edited: number; seen: number; expires?: number; status?: string; note?: string;
};

async function fetchImage(slug: string, kind: string): Promise<string | null> {
  const ext = kind === 'room' ? 'jpg' : 'png';
  try {
    const res = await fetch(`${BASE}/demo/${slug}.${ext}`);
    if (!res.ok) return null;
    return await saveBlobPhoto(await res.blob(), ext);
  } catch {
    return null;
  }
}

/** Replace everything with the demo library. */
export async function loadDemo(): Promise<void> {
  const specs: Spec[] = await (await fetch(`${BASE}/demo/demo.json`)).json();
  await wipeAll();
  try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
  const db = await getDb();
  const people = [await addPerson('Alex'), await addPerson('Sam'), await addPerson('Priya')];
  setMeId(people[0].id);
  const now = Date.now();
  const ids = new Map<string, string>();
  let i = 0;
  for (const s of specs) {
    const rel = await fetchImage(s.slug, s.kind);
    const node = await createNode(
      {
        parent_id: s.parent ? ids.get(s.parent)! : null,
        kind: s.kind,
        name: s.name,
        photo_uri: rel,
        cutout_uri: s.kind === 'room' ? null : rel,
        qty: s.qty ?? 1,
        tags: s.tags ?? [],
      },
      { silent: true },
    );
    ids.set(s.slug, node.id);
    const created = now - s.created * DAY;
    const edited = now - s.edited * DAY;
    const seen = now - s.seen * DAY;
    const seenBy = people[i % 3].id;
    const expires = s.expires == null ? null : now + s.expires * DAY;
    await db.runAsync(
      'UPDATE nodes SET created_at = ?, updated_at = ?, last_seen_at = ?, last_seen_by = ?, expires_at = ?, status = ? WHERE id = ?',
      [created, edited, seen, seenBy, expires, s.status ?? 'active', node.id],
    );
    await db.runAsync('DELETE FROM events WHERE node_id = ?', [node.id]);
    const ev = async (type: string, at: number, who: string | null, detail?: unknown) =>
      db.runAsync('INSERT INTO events(id, node_id, type, person_id, at, detail) VALUES (?, ?, ?, ?, ?, ?)', [
        Crypto.randomUUID(), node.id, type, who, at, detail == null ? null : JSON.stringify(detail),
      ]);
    await ev('created', created, people[0].id);
    if (s.kind === 'item' && s.created - s.seen > 30) await ev('moved', created + 20 * DAY, people[(i + 1) % 3].id, { to: 'its current box' });
    if (s.status && s.status !== 'active') await ev('status', edited, people[1].id, { status: s.status, note: s.note ?? null });
    if (s.expires != null) await ev('expiry', created + DAY, people[0].id, { expiresAt: expires });
    await ev('seen', seen, seenBy);
    i++;
  }
  try { localStorage.setItem(DEMO_KEY, JSON.stringify({ nodes: [...ids.values()], people: people.map((p) => p.id) })); } catch { /* ignore */ }
  await setLastBackup(Date.now());
  notifyDataChanged();
}

/** Used by the "?demo=1" link: only fills an empty library, never overwrites someone's data. */
export async function maybeLoadDemoFromUrl(isEmpty: () => Promise<boolean>): Promise<boolean> {
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get('demo') !== '1') return false;
    if (!(await isEmpty()) || (await listPeople()).length) return false;
    await loadDemo();
    window.history.replaceState(null, '', window.location.pathname);
    return true;
  } catch (e) {
    console.warn('demo load failed', e);
    return false;
  }
}
