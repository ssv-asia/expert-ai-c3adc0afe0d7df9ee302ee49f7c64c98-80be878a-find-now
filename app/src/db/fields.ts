import * as Crypto from 'expo-crypto';

import { rootOf } from './codes';
import { getDb, notifyDataChanged } from './index';

export const FIELD_TYPES = ['text', 'number', 'date', 'bool'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  bool: 'Yes / No',
};

export type FieldDef = { id: string; root_id: string; name: string; type: FieldType; sort: number };

/** Top-level place that owns this node's fields (the node itself if it has no parent). */
export async function getRootId(nodeId: string): Promise<string | null> {
  const db = await getDb();
  return rootOf(db, nodeId);
}

export async function listFields(rootId: string): Promise<FieldDef[]> {
  const db = await getDb();
  return db.getAllAsync<FieldDef>('SELECT * FROM field_defs WHERE root_id = ? ORDER BY sort ASC, name ASC', [rootId]);
}

export async function listFieldsForNode(nodeId: string): Promise<FieldDef[]> {
  const root = await getRootId(nodeId);
  return root ? listFields(root) : [];
}

export async function createField(rootId: string, name: string, type: FieldType): Promise<FieldDef> {
  const db = await getDb();
  const clean = name.trim().slice(0, 40);
  if (!clean) throw new Error('Give the field a name.');
  const existing = await listFields(rootId);
  if (existing.some((f) => f.name.toLowerCase() === clean.toLowerCase())) throw new Error(`There is already a field called “${clean}”.`);
  const id = Crypto.randomUUID();
  const sort = existing.length ? Math.max(...existing.map((f) => f.sort)) + 1 : 0;
  await db.runAsync('INSERT INTO field_defs(id, root_id, name, type, sort) VALUES (?, ?, ?, ?, ?)', [id, rootId, clean, type, sort]);
  notifyDataChanged();
  return { id, root_id: rootId, name: clean, type, sort };
}

export async function deleteField(fieldId: string) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM field_values WHERE field_id = ?', [fieldId]);
    await db.runAsync('DELETE FROM field_defs WHERE id = ?', [fieldId]);
  });
  notifyDataChanged();
}

export async function getFieldValues(nodeId: string): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ field_id: string; value: string | null }>('SELECT field_id, value FROM field_values WHERE node_id = ?', [nodeId]);
  const out: Record<string, string> = {};
  for (const r of rows) if (r.value !== null) out[r.field_id] = r.value;
  return out;
}

/** Normalise user input for a type. Returns null for empty or invalid input (invalid is dropped, not stored). */
export function normalizeValue(type: FieldType, raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  switch (type) {
    case 'number': {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) ? String(n) : null;
    }
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
    case 'bool':
      return v === '1' || v === '0' ? v : null;
    default:
      return v.slice(0, 500);
  }
}

export async function setFieldValues(nodeId: string, defs: FieldDef[], values: Record<string, string>, opts: { silent?: boolean } = {}) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const d of defs) {
      const v = normalizeValue(d.type, values[d.id] ?? '');
      if (v === null) await db.runAsync('DELETE FROM field_values WHERE node_id = ? AND field_id = ?', [nodeId, d.id]);
      else await db.runAsync('INSERT OR REPLACE INTO field_values(node_id, field_id, value) VALUES (?, ?, ?)', [nodeId, d.id, v]);
    }
  });
  if (!opts.silent) notifyDataChanged();
}

/** Human-readable value for display. */
export function displayValue(type: FieldType, v: string): string {
  if (type === 'bool') return v === '1' ? 'Yes' : 'No';
  return v;
}

export async function listAllFields(): Promise<FieldDef[]> {
  const db = await getDb();
  return db.getAllAsync<FieldDef>('SELECT * FROM field_defs ORDER BY root_id ASC, sort ASC');
}

/** Every stored value, grouped by node. */
export async function allFieldValues(): Promise<Map<string, Record<string, string>>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ node_id: string; field_id: string; value: string | null }>('SELECT node_id, field_id, value FROM field_values');
  const m = new Map<string, Record<string, string>>();
  for (const r of rows) {
    if (r.value === null) continue;
    const cur = m.get(r.node_id) ?? {};
    cur[r.field_id] = r.value;
    m.set(r.node_id, cur);
  }
  return m;
}

/** Find a field by name in a place, or create it. Used when restoring a backup. */
export async function ensureField(rootId: string, name: string, type: FieldType): Promise<FieldDef> {
  const existing = (await listFields(rootId)).find((f) => f.name.toLowerCase() === name.trim().toLowerCase());
  return existing ?? createField(rootId, name, type);
}

export async function setFieldValueRaw(nodeId: string, def: FieldDef, raw: string) {
  const db = await getDb();
  const v = normalizeValue(def.type, raw);
  if (v === null) return;
  await db.runAsync('INSERT OR REPLACE INTO field_values(node_id, field_id, value) VALUES (?, ?, ?)', [nodeId, def.id, v]);
}
