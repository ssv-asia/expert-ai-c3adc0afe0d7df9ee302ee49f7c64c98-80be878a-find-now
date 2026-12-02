export type AccountUser = { id: string; email: string; name: string; demo: boolean };
export type LibraryInfo = { id: string; name: string; role: 'owner' | 'member'; invite?: string | null; members: number };
export type Member = { name: string; role: string; joined_at: number };

export type AccountState = {
  user: AccountUser | null;
  libraries: LibraryInfo[];
  libraryId: string | null;
  syncing: boolean;
  /** Short progress note while syncing, e.g. "Uploading photos 3/48". */
  note: string | null;
  lastSyncAt: number | null;
  error: string | null;
};

export const SIGNED_OUT: AccountState = { user: null, libraries: [], libraryId: null, syncing: false, note: null, lastSyncAt: null, error: null };

export const DEMO_EMAIL = 'demo@ssv.asia';
export const DEMO_PASSWORD = 'finddemo';
