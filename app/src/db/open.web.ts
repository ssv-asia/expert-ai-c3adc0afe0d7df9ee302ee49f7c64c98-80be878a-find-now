import initSqlJs, { type Database, type SqlValue } from 'sql.js';

import { idbGet, idbPut } from '@/lib/idb';

import type { Db, SqlParam } from './open-types';

/**
 * Web: sql.js (SQLite compiled to WebAssembly). Unlike expo-sqlite's web build it needs no
 * SharedArrayBuffer / cross-origin-isolation headers, so it works on GitHub Pages and Safari.
 * The whole database is saved to IndexedDB shortly after every write.
 */
const PERSIST_DELAY_MS = 300;

export async function openDb(): Promise<Db> {
  const base = process.env.EXPO_BASE_URL ?? '';
  const SQL = await initSqlJs({ locateFile: () => `${base.replace(/\/$/, '')}/sql-wasm.wasm` });
  const saved = await idbGet<Uint8Array>('kv', 'db');
  const db: Database = saved ? new SQL.Database(saved) : new SQL.Database();

  // Ask the browser not to evict our data under storage pressure (best effort).
  try {
    await navigator.storage?.persist?.();
  } catch {
    // ignore
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  const flush = async () => {
    if (!dirty) return;
    dirty = false;
    await idbPut('kv', 'db', db.export());
  };
  const markDirty = () => {
    dirty = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      flush().catch((e) => console.warn('persist failed', e));
    }, PERSIST_DELAY_MS);
  };
  const flushNow = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    flush().catch(() => {});
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushNow());
    window.addEventListener('pagehide', flushNow);
  }

  function all<T>(sql: string, params: SqlParam[] = []): T[] {
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params as SqlValue[]);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  }

  return {
    async execAsync(sql) {
      db.exec(sql);
      markDirty();
    },
    async runAsync(sql, params = []) {
      db.run(sql, params as SqlValue[]);
      markDirty();
      return undefined;
    },
    async getAllAsync<T>(sql: string, params?: SqlParam[]) {
      return all<T>(sql, params);
    },
    async getFirstAsync<T>(sql: string, params?: SqlParam[]) {
      return all<T>(sql, params)[0] ?? null;
    },
    async withTransactionAsync(task) {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      markDirty();
    },
  };
}
