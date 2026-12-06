import { useCallback, useEffect, useRef, useState } from 'react';

import { openDb } from './open';
import type { Db } from './open-types';

let dbPromise: Promise<Db> | null = null;

export function getDb(): Promise<Db> {
  dbPromise ??= open();
  return dbPromise;
}

async function open() {
  const db = await openDb();
  await migrate(db);
  // Backfill codes for boxes that predate them (cheap no-op when none are missing).
  const { ensureCodesWith } = await import('./codes');
  await ensureCodesWith(db);
  return db;
}

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY NOT NULL,
    parent_id TEXT,
    kind TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    notes TEXT,
    photo_uri TEXT,
    cutout_uri TEXT,
    qty INTEGER NOT NULL DEFAULT 1,
    sort INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_nodes_parent ON nodes(parent_id, deleted_at);
  CREATE TABLE IF NOT EXISTS tags (
    node_id TEXT NOT NULL,
    tag TEXT NOT NULL,
    PRIMARY KEY (node_id, tag)
  );
  CREATE INDEX IF NOT EXISTS idx_tags_tag ON tags(tag);
  `,
  // v2: short box codes (A05) shown like BoxRay
  `ALTER TABLE nodes ADD COLUMN code TEXT;`,
  // v3: typed custom fields, defined once per top-level place
  `
  CREATE TABLE IF NOT EXISTS field_defs (
    id TEXT PRIMARY KEY NOT NULL,
    root_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_field_defs_root ON field_defs(root_id);
  CREATE TABLE IF NOT EXISTS field_values (
    node_id TEXT NOT NULL,
    field_id TEXT NOT NULL,
    value TEXT,
    PRIMARY KEY (node_id, field_id)
  );
  CREATE INDEX IF NOT EXISTS idx_field_values_field ON field_values(field_id);
  `,
  // v4: tracking. Status, "last seen", expiry, people and an activity log (the groundwork for sharing)
  `
  ALTER TABLE nodes ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
  ALTER TABLE nodes ADD COLUMN last_seen_at INTEGER;
  ALTER TABLE nodes ADD COLUMN last_seen_by TEXT;
  ALTER TABLE nodes ADD COLUMN expires_at INTEGER;
  UPDATE nodes SET last_seen_at = updated_at WHERE last_seen_at IS NULL;
  CREATE TABLE IF NOT EXISTS people (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY NOT NULL,
    node_id TEXT NOT NULL,
    type TEXT NOT NULL,
    person_id TEXT,
    at INTEGER NOT NULL,
    detail TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_events_node ON events(node_id, at);
  CREATE INDEX IF NOT EXISTS idx_events_at ON events(at);
  `,
  // v5: sync bookkeeping. What was last sent/received per record, and which events still need sending.
  `
  ALTER TABLE events ADD COLUMN synced INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE IF NOT EXISTS sync_state (
    key TEXT PRIMARY KEY NOT NULL,
    hash TEXT,
    v INTEGER NOT NULL DEFAULT 0,
    photo_uri TEXT,
    cutout_uri TEXT,
    photo_rev TEXT,
    cutout_rev TEXT
  );
  `,
  // v6: colour label, lent-to tracking (who has it, since when, when it is due back)
  `
  ALTER TABLE nodes ADD COLUMN color TEXT;
  ALTER TABLE nodes ADD COLUMN lent_to TEXT;
  ALTER TABLE nodes ADD COLUMN lent_at INTEGER;
  ALTER TABLE nodes ADD COLUMN lent_due INTEGER;
  `,
];

async function migrate(db: Db) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]);
    });
    version += 1;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}

// --- tiny change-notification bus so screens refetch after any write ---
const listeners = new Set<() => void>();
export function notifyDataChanged() {
  listeners.forEach((l) => l());
}
export function subscribeData(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Run a query and re-run it whenever data changes. Returns undefined while
 * loading the first time. Keeps previous data visible during refetch (no flicker).
 */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | undefined; reload: () => void } {
  const [data, setData] = useState<T | undefined>(undefined);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const seq = useRef(0);

  const reload = useCallback(() => {
    const mine = ++seq.current;
    fnRef.current()
      .then((result) => {
        if (mine === seq.current) setData(result);
      })
      .catch((e) => console.warn('query failed', e));
  }, []);

  useEffect(() => {
    reload();
    listeners.add(reload);
    return () => {
      listeners.delete(reload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, ...deps]);

  return { data, reload };
}
