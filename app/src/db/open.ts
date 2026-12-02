import * as SQLite from 'expo-sqlite';

import type { Db } from './open-types';

/** Native (iOS/Android): expo-sqlite. */
export async function openDb(): Promise<Db> {
  const db = await SQLite.openDatabaseAsync('findnow.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  return db as unknown as Db;
}
