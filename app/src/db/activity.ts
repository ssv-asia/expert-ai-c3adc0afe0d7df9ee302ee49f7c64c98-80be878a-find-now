// Tracking: who saw an item last, status changes, expiry and a per-item history. Works fully on this device;
// the same records are what live sharing will sync later.
import * as Crypto from 'expo-crypto';

import { getDb, notifyDataChanged } from './index';
import type { NodeStatus } from './types';

export type Person = { id: string; name: string; color: string; created_at: number };
export type EventType = 'created' | 'seen' | 'moved' | 'status' | 'edited' | 'expiry' | 'photo';
export type NodeEvent = { id: string; node_id: string; type: EventType; person_id: string | null; at: number; detail: string | null };

export const PERSON_COLORS = ['#E5484D', '#F76B15', '#F5D90A', '#30A46C', '#0091FF', '#8E4EC6', '#E93D82', '#12A594'];

const ME_KEY = 'findnow.me';
let meCache: string | null | undefined;

export function getMeId(): string | null {
  if (meCache !== undefined) return meCache;
  try {
    meCache = typeof localStorage !== 'undefined' ? localStorage.getItem(ME_KEY) : null;
  } catch {
    meCache = null;
  }
  return meCache;
}
export function setMeId(id: string | null) {
  meCache = id;
  try {
    if (typeof localStorage === 'undefined') return;
    if (id) localStorage.setItem(ME_KEY, id);
    else localStorage.removeItem(ME_KEY);
  } catch {
    // ignore
  }
  notifyDataChanged();
}

export async function listPeople(): Promise<Person[]> {
  const db = await getDb();
  return db.getAllAsync<Person>('SELECT * FROM people ORDER BY created_at ASC');
}

export async function addPerson(name: string): Promise<Person> {
  const db = await getDb();
  const n = (await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM people'))?.c ?? 0;
  const person: Person = { id: Crypto.randomUUID(), name: name.trim().slice(0, 40) || 'Someone', color: PERSON_COLORS[n % PERSON_COLORS.length], created_at: Date.now() };
  await db.runAsync('INSERT INTO people(id, name, color, created_at) VALUES (?, ?, ?, ?)', [person.id, person.name, person.color, person.created_at]);
  if (!getMeId()) setMeId(person.id);
  notifyDataChanged();
  return person;
}

export async function removePerson(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM people WHERE id = ?', [id]);
  if (getMeId() === id) setMeId(null);
  notifyDataChanged();
}

export async function logEvent(nodeId: string, type: EventType, detail?: Record<string, unknown> | string | null, at = Date.now()) {
  const db = await getDb();
  await db.runAsync('INSERT INTO events(id, node_id, type, person_id, at, detail) VALUES (?, ?, ?, ?, ?, ?)', [
    Crypto.randomUUID(),
    nodeId,
    type,
    getMeId(),
    at,
    detail == null ? null : typeof detail === 'string' ? detail : JSON.stringify(detail),
  ]);
}

export async function listEvents(nodeId: string, limit = 50): Promise<NodeEvent[]> {
  const db = await getDb();
  return db.getAllAsync<NodeEvent>('SELECT * FROM events WHERE node_id = ? ORDER BY at DESC LIMIT ?', [nodeId, limit]);
}

export type RecentEvent = NodeEvent & { name: string };
export async function recentActivity(limit = 30): Promise<RecentEvent[]> {
  const db = await getDb();
  return db.getAllAsync<RecentEvent>(
    `SELECT e.*, n.name AS name FROM events e JOIN nodes n ON n.id = e.node_id
     WHERE n.deleted_at IS NULL AND e.type != 'seen' ORDER BY e.at DESC LIMIT ?`,
    [limit],
  );
}

/** "I just saw it": the one-tap confirmation that an item is still where the app says it is. */
export async function markSeen(nodeId: string) {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync("UPDATE nodes SET last_seen_at = ?, last_seen_by = ?, status = CASE WHEN status = 'active' THEN status ELSE 'active' END WHERE id = ?", [now, getMeId(), nodeId]);
  await logEvent(nodeId, 'seen', null, now);
  notifyDataChanged();
}

export async function setStatus(nodeId: string, status: NodeStatus, note?: string) {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync(status === 'lent' ? 'UPDATE nodes SET status = ?, updated_at = ? WHERE id = ?' : 'UPDATE nodes SET status = ?, lent_to = NULL, lent_at = NULL, lent_due = NULL, updated_at = ? WHERE id = ?', [status, now, nodeId]);
  await logEvent(nodeId, 'status', { status, note: note ?? null }, now);
  notifyDataChanged();
}

export async function setExpiry(nodeId: string, expiresAt: number | null) {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync('UPDATE nodes SET expires_at = ?, updated_at = ? WHERE id = ?', [expiresAt, now, nodeId]);
  await logEvent(nodeId, 'expiry', { expiresAt }, now);
  notifyDataChanged();
}

export function describeEvent(e: NodeEvent, people: Person[]): string {
  const who = people.find((p) => p.id === e.person_id)?.name;
  const by = who ? ` by ${who}` : '';
  let d: any = null;
  try { d = e.detail ? JSON.parse(e.detail) : null; } catch { d = e.detail; }
  switch (e.type) {
    case 'created': return `Added${by}`;
    case 'seen': return `Seen${by}`;
    case 'moved': return `Moved to ${d?.to ?? 'a new place'}${by}`;
    case 'status':
      if (d?.status === 'lent') return `Lent out${d?.note ? ' ' + d.note : ''}${by}`;
      if (d?.note === 'back') return `Back home${by}`;
      return `Marked "${d?.status ?? ''}"${by}`;
    case 'expiry': return d?.expiresAt ? `Expiry set to ${new Date(d.expiresAt).toLocaleDateString()}${by}` : `Expiry cleared${by}`;
    case 'photo': return `Photo changed${by}`;
    default: return `Edited${by}`;
  }
}

/** Lend something to someone. The main screen lists everything that is out, so it does not get forgotten. */
export async function lendNode(nodeId: string, to: string, dueAt: number | null = null) {
  const db = await getDb();
  const now = Date.now();
  const who = to.trim();
  await db.runAsync("UPDATE nodes SET status = 'lent', lent_to = ?, lent_at = ?, lent_due = ?, updated_at = ? WHERE id = ?", [who || null, now, dueAt, now, nodeId]);
  await logEvent(nodeId, 'status', { status: 'lent', note: who ? `to ${who}` : null }, now);
  notifyDataChanged();
}

/** It is back. One tap. */
export async function returnNode(nodeId: string) {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync("UPDATE nodes SET status = 'active', lent_to = NULL, lent_at = NULL, lent_due = NULL, last_seen_at = ?, updated_at = ? WHERE id = ?", [now, now, nodeId]);
  await logEvent(nodeId, 'status', { status: 'active', note: 'back' }, now);
  notifyDataChanged();
}
