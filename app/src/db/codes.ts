import type { Db } from './open-types';

/** A, B … Z, then R26, R27 … for very large inventories. */
export function prefixFor(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : `R${index}`;
}

export function formatCode(prefix: string, n: number): string {
  return `${prefix}${String(n).padStart(2, '0')}`;
}

export async function rootOf(db: Db, id: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ id: string }>(
    `WITH RECURSIVE up(id, parent_id, depth) AS (
       SELECT id, parent_id, 0 FROM nodes WHERE id = ?
       UNION ALL
       SELECT n.id, n.parent_id, up.depth + 1 FROM nodes n JOIN up ON n.id = up.parent_id WHERE up.depth < 64
     ) SELECT id FROM up WHERE parent_id IS NULL`,
    [id],
  );
  return row?.id ?? null;
}

/** Give a container the next free code under its top-level place (A01, A02 …). */
export async function assignCodeWith(db: Db, id: string): Promise<string | null> {
  const root = await rootOf(db, id);
  if (!root) return null;
  const roots = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM nodes WHERE parent_id IS NULL ORDER BY sort ASC, created_at ASC',
  );
  const idx = Math.max(0, roots.findIndex((r) => r.id === root));
  const prefix = prefixFor(idx);
  const rows = await db.getAllAsync<{ code: string }>(
    `SELECT code FROM nodes WHERE code LIKE ? ESCAPE '\\'`,
    [`${prefix}%`],
  );
  let max = 0;
  for (const r of rows) {
    const rest = r.code.slice(prefix.length);
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  const code = formatCode(prefix, max + 1);
  await db.runAsync('UPDATE nodes SET code = ? WHERE id = ?', [code, id]);
  return code;
}

export async function ensureCodesWith(db: Db) {
  const missing = await db.getAllAsync<{ id: string }>(
    `SELECT id FROM nodes WHERE kind = 'container' AND code IS NULL AND deleted_at IS NULL ORDER BY created_at ASC`,
  );
  for (const m of missing) await assignCodeWith(db, m.id);
}
