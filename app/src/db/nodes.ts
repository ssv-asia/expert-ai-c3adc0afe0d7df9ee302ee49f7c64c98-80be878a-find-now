import * as Crypto from 'expo-crypto';

import { deletePhotoFile, readPhotoBase64, writePhotoFromBase64 } from '@/lib/photos';

import { getMeId, logEvent } from './activity';
import { assignCodeWith } from './codes';
import { getDb, notifyDataChanged } from './index';
import type { NodeInput, NodeRow, NodeWithCount } from './types';

const LIVE = 'deleted_at IS NULL';

/** 'manual' | 'name' | 'recent' | `field:<id>:n` (numeric) | `field:<id>:t` (text or date). */
export type ChildSort = string;

export async function listChildren(
  parentId: string | null,
  opts: { tag?: string | null; sort?: ChildSort } = {},
): Promise<NodeWithCount[]> {
  const db = await getDb();
  const conds = [parentId === null ? 'n.parent_id IS NULL' : 'n.parent_id = ?', 'n.deleted_at IS NULL'];
  const args: string[] = parentId === null ? [] : [parentId];
  if (opts.tag) {
    conds.push('EXISTS (SELECT 1 FROM tags t WHERE t.node_id = n.id AND t.tag = ?)');
    args.push(opts.tag);
  }
  let order = 'n.sort ASC, n.created_at ASC';
  if (opts.sort === 'name') order = 'LOWER(n.name) ASC';
  else if (opts.sort === 'recent') order = 'n.updated_at DESC';
  else if (opts.sort?.startsWith('field:')) {
    const [, fieldId, kind] = opts.sort.split(':');
    const val = `(SELECT fv.value FROM field_values fv WHERE fv.node_id = n.id AND fv.field_id = ?)`;
    // Items without a value go last.
    order = `(${val} IS NULL) ASC, ${kind === 'n' ? `CAST(${val} AS REAL)` : `LOWER(${val})`} ASC, LOWER(n.name) ASC`;
    args.push(fieldId, fieldId);
  }
  return db.getAllAsync<NodeWithCount>(
    `SELECT n.*, (SELECT COUNT(*) FROM nodes c WHERE c.parent_id = n.id AND c.deleted_at IS NULL) AS child_count
     FROM nodes n WHERE ${conds.join(' AND ')} ORDER BY ${order}`,
    args,
  );
}

/** Tags used by the direct children of a node (for the dashed filter chips). */
export async function getChildTagCounts(parentId: string | null): Promise<{ tag: string; count: number }[]> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT t.tag AS tag, COUNT(*) AS count FROM tags t JOIN nodes n ON n.id = t.node_id
     WHERE ${parentId === null ? 'n.parent_id IS NULL' : 'n.parent_id = ?'} AND n.deleted_at IS NULL
     GROUP BY t.tag ORDER BY count DESC, t.tag ASC`,
    parentId === null ? [] : [parentId],
  );
}

export async function getNode(id: string): Promise<NodeRow | null> {
  if (!id) return null;
  const db = await getDb();
  return db.getFirstAsync<NodeRow>(`SELECT * FROM nodes WHERE id = ? AND ${LIVE}`, [id]);
}

/** Ancestors from the top-level node down to (and including) the node itself. */
export async function getPath(id: string): Promise<NodeRow[]> {
  if (!id) return [];
  const db = await getDb();
  const rows = await db.getAllAsync<NodeRow & { depth: number }>(
    `WITH RECURSIVE up(id, depth) AS (
       SELECT id, 0 FROM nodes WHERE id = ?
       UNION ALL
       SELECT n.parent_id, up.depth + 1 FROM nodes n JOIN up ON n.id = up.id
        WHERE n.parent_id IS NOT NULL AND up.depth < 64
     )
     SELECT n.*, up.depth FROM up JOIN nodes n ON n.id = up.id
     ORDER BY up.depth DESC`,
    [id],
  );
  return rows;
}

export function pathLabel(path: NodeRow[], includeSelf = true): string {
  const parts = (includeSelf ? path : path.slice(0, -1)).map((n) => n.name || 'Untitled');
  return parts.join(' › ');
}

/** All live descendants (not including the node itself). */
export async function getDescendants(id: string): Promise<NodeRow[]> {
  const db = await getDb();
  return db.getAllAsync<NodeRow>(
    `WITH RECURSIVE down(id, depth) AS (
       SELECT id, 0 FROM nodes WHERE parent_id = ? AND ${LIVE}
       UNION ALL
       SELECT n.id, down.depth + 1 FROM nodes n JOIN down ON n.parent_id = down.id
        WHERE n.deleted_at IS NULL AND down.depth < 64
     )
     SELECT n.* FROM nodes n JOIN down ON n.id = down.id ORDER BY n.created_at ASC`,
    [id],
  );
}

export async function getAllNodes(): Promise<NodeRow[]> {
  const db = await getDb();
  return db.getAllAsync<NodeRow>(`SELECT * FROM nodes WHERE ${LIVE} ORDER BY created_at ASC`);
}

export async function countNodes(): Promise<number> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM nodes WHERE ${LIVE}`);
  return r?.c ?? 0;
}

export async function getTags(nodeId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ tag: string }>('SELECT tag FROM tags WHERE node_id = ? ORDER BY tag', [nodeId]);
  return rows.map((r) => r.tag);
}

export async function getAllTagsWithCounts(): Promise<{ tag: string; count: number }[]> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT t.tag AS tag, COUNT(*) AS count FROM tags t JOIN nodes n ON n.id = t.node_id
     WHERE n.deleted_at IS NULL GROUP BY t.tag ORDER BY count DESC, t.tag ASC`,
  );
}

export function normalizeTag(t: string): string {
  return t.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
}

export async function setTags(nodeId: string, tags: string[]) {
  const db = await getDb();
  const clean = Array.from(new Set(tags.map(normalizeTag).filter(Boolean)));
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM tags WHERE node_id = ?', [nodeId]);
    for (const tag of clean) {
      await db.runAsync('INSERT OR IGNORE INTO tags(node_id, tag) VALUES (?, ?)', [nodeId, tag]);
    }
  });
  notifyDataChanged();
}

export async function createNode(input: NodeInput, opts: { id?: string; silent?: boolean } = {}): Promise<NodeRow> {
  const db = await getDb();
  const id = opts.id ?? Crypto.randomUUID();
  const now = Date.now();
  const next = await db.getFirstAsync<{ m: number | null }>(
    `SELECT MAX(sort) AS m FROM nodes WHERE ${input.parent_id === null ? 'parent_id IS NULL' : 'parent_id = ?'}`,
    input.parent_id === null ? [] : [input.parent_id],
  );
  const sort = (next?.m ?? -1) + 1;
  await db.runAsync(
    `INSERT INTO nodes(id, parent_id, kind, name, notes, photo_uri, cutout_uri, qty, sort, created_at, updated_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.parent_id,
      input.kind,
      input.name.trim(),
      input.notes ?? null,
      input.photo_uri ?? null,
      input.cutout_uri ?? null,
      Math.max(1, input.qty ?? 1),
      sort,
      now,
      now,
      now,
    ],
  );
  await logEvent(id, 'created', null, now);
  if (input.tags?.length) {
    for (const tag of Array.from(new Set(input.tags.map(normalizeTag).filter(Boolean)))) {
      await db.runAsync('INSERT OR IGNORE INTO tags(node_id, tag) VALUES (?, ?)', [id, tag]);
    }
  }
  if (input.kind === 'container') await assignCodeWith(db, id);
  if (!opts.silent) notifyDataChanged();
  return (await getNode(id))!;
}

export type NodePatch = Partial<Pick<NodeRow, 'kind' | 'name' | 'notes' | 'photo_uri' | 'cutout_uri' | 'qty' | 'expires_at' | 'color' | 'code'>>;

export async function updateNode(id: string, patch: NodePatch) {
  const db = await getDb();
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    sets.push(`${k} = ?`);
    vals.push(k === 'name' && typeof v === 'string' ? v.trim() : (v as string | number | null));
  }
  if (!sets.length) return;
  sets.push('updated_at = ?');
  vals.push(Date.now());
  vals.push(id);
  await db.runAsync(`UPDATE nodes SET ${sets.join(', ')} WHERE id = ?`, vals);
  if (patch.kind === 'container') {
    const cur = await db.getFirstAsync<{ code: string | null }>('SELECT code FROM nodes WHERE id = ?', [id]);
    if (!cur?.code) await assignCodeWith(db, id);
  }
  notifyDataChanged();
}

/** Ids that are the node itself or any descendant (used to forbid moving into own subtree). */
export async function subtreeIds(id: string): Promise<string[]> {
  if (!id) return [];
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>(
    `WITH RECURSIVE down(id, depth) AS (
       SELECT id, 0 FROM nodes WHERE id = ?
       UNION ALL
       SELECT n.id, down.depth + 1 FROM nodes n JOIN down ON n.parent_id = down.id WHERE down.depth < 64
     ) SELECT id FROM down`,
    [id],
  );
  return rows.map((r) => r.id);
}

export async function moveNode(id: string, newParentId: string | null) {
  if (newParentId !== null) {
    const ids = await subtreeIds(id);
    if (ids.includes(newParentId)) throw new Error('You cannot move something inside itself.');
  }
  const db = await getDb();
  const next = await db.getFirstAsync<{ m: number | null }>(
    `SELECT MAX(sort) AS m FROM nodes WHERE ${newParentId === null ? 'parent_id IS NULL' : 'parent_id = ?'}`,
    newParentId === null ? [] : [newParentId],
  );
  const dest = newParentId ? (await getNode(newParentId))?.name ?? 'a new place' : 'top level';
  const now = Date.now();
  await db.runAsync('UPDATE nodes SET parent_id = ?, sort = ?, updated_at = ?, last_seen_at = ?, last_seen_by = ? WHERE id = ?', [
    newParentId,
    (next?.m ?? -1) + 1,
    now,
    now,
    getMeId(),
    id,
  ]);
  await logEvent(id, 'moved', { to: dest }, now);
  notifyDataChanged();
}

/** Soft-delete a node and its whole subtree. */
/** Soft-deletes the item and everything inside it. Returns the ids so the deletion can be undone. */
export async function deleteNode(id: string): Promise<string[]> {
  const db = await getDb();
  const ids = await subtreeIds(id);
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const nid of ids) {
      await db.runAsync('UPDATE nodes SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, nid]);
    }
  });
  notifyDataChanged();
  return ids;
}

/** Brings back what deleteNode removed. */
export async function restoreNodes(ids: string[]) {
  const db = await getDb();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const nid of ids) await db.runAsync('UPDATE nodes SET deleted_at = NULL, updated_at = ? WHERE id = ?', [now, nid]);
  });
  notifyDataChanged();
}

/** Hard-delete everything, including photo files. */
export async function wipeAll() {
  const db = await getDb();
  const rows = await db.getAllAsync<{ photo_uri: string | null; cutout_uri: string | null }>(
    'SELECT photo_uri, cutout_uri FROM nodes',
  );
  for (const r of rows) {
    deletePhotoFile(r.photo_uri);
    deletePhotoFile(r.cutout_uri);
  }
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM tags');
    await db.runAsync('DELETE FROM events');
    await db.runAsync('DELETE FROM field_values');
    await db.runAsync('DELETE FROM field_defs');
    await db.runAsync('DELETE FROM nodes');
  });
  notifyDataChanged();
}

export type SearchHit = { node: NodeRow; path: NodeRow[]; matchedTag?: string };

export async function search(
  query: string,
  tag: string | null,
  scopeId: string | null = null,
  limit = 60,
): Promise<SearchHit[]> {
  const db = await getDb();
  const q = query.trim().toLowerCase();
  if (!q && !tag) return [];
  const conds: string[] = ['n.deleted_at IS NULL'];
  const args: string[] = [];
  if (q) {
    const like = `%${q.replace(/[%_]/g, (m) => '\\' + m)}%`;
    conds.push(
      `(LOWER(n.name) LIKE ? ESCAPE '\\' OR LOWER(IFNULL(n.notes,'')) LIKE ? ESCAPE '\\'
        OR LOWER(IFNULL(n.code,'')) LIKE ? ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM field_values fv WHERE fv.node_id = n.id AND LOWER(fv.value) LIKE ? ESCAPE '\\')
        OR EXISTS (SELECT 1 FROM tags t WHERE t.node_id = n.id AND t.tag LIKE ? ESCAPE '\\'))`,
    );
    args.push(like, like, like, like, like);
  }
  if (tag) {
    conds.push('EXISTS (SELECT 1 FROM tags t WHERE t.node_id = n.id AND t.tag = ?)');
    args.push(tag);
  }
  if (scopeId) {
    conds.push(
      `n.id IN (WITH RECURSIVE down(id, depth) AS (
         SELECT id, 0 FROM nodes WHERE parent_id = ?
         UNION ALL
         SELECT c.id, down.depth + 1 FROM nodes c JOIN down ON c.parent_id = down.id WHERE down.depth < 64
       ) SELECT id FROM down)`,
    );
    args.push(scopeId);
  }
  const nodes = await db.getAllAsync<NodeRow>(
    `SELECT n.* FROM nodes n WHERE ${conds.join(' AND ')}
     ORDER BY (LOWER(n.name) = ?) DESC, (LOWER(n.name) LIKE ?) DESC, n.updated_at DESC LIMIT ${limit}`,
    [...args, q, `${q}%`],
  );
  return Promise.all(nodes.map(async (node) => ({ node, path: await getPath(node.id) })));
}

/** A copy of an item or box, with everything inside it. The copy sits right next to the original. Returns the new top id. */
export async function duplicateNode(id: string): Promise<string | null> {
  const src = await getNode(id);
  if (!src) return null;
  const copyOne = async (n: NodeRow, parent: string | null, rename: boolean): Promise<string> => {
    const tags = await getTags(n.id);
    // Each node owns its picture files (editing one deletes the old file), so a copy gets its own.
    const dup = async (rel: string | null) => {
      if (!rel) return null;
      try { const b = await readPhotoBase64(rel); return b ? await writePhotoFromBase64(b, rel.endsWith('.png') ? 'png' : 'jpg') : null; } catch { return null; }
    };
    const [photo, cut] = [await dup(n.photo_uri), await dup(n.cutout_uri)];
    const made = await createNode(
      { parent_id: parent, kind: n.kind, name: rename ? `${n.name || 'Untitled'} copy` : n.name, notes: n.notes, photo_uri: photo, cutout_uri: cut, qty: n.qty, tags },
      { silent: true },
    );
    if (n.color || n.expires_at) await updateNode(made.id, { color: n.color, expires_at: n.expires_at });
    const kids = await listChildren(n.id);
    for (const k of kids) await copyOne(k, made.id, false);
    return made.id;
  };
  const newId = await copyOne(src, src.parent_id, true);
  notifyDataChanged();
  return newId;
}
