// Web: localStorage. Weaker than the iOS Keychain; fine for test builds, disclose before release.
const KEY_API = 'findnow.anthropicKey';
const KEY_AUTO = 'findnow.autoSuggest';

function get(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function set(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    // ignore (private mode etc.)
  }
}

export async function getApiKey(): Promise<string | null> {
  return get(KEY_API);
}
export async function setApiKey(key: string | null) {
  set(KEY_API, key ? key.trim() : null);
}
export async function getAutoSuggest(): Promise<boolean> {
  return get(KEY_AUTO) !== 'off';
}
export async function setAutoSuggest(on: boolean) {
  set(KEY_AUTO, on ? 'on' : 'off');
}

const KEY_BACKUP = 'findnow.lastBackup';

export async function getLastBackup(): Promise<number | null> {
  const v = get(KEY_BACKUP);
  return v ? Number(v) : null;
}

export async function setLastBackup(ms: number) {
  set(KEY_BACKUP, String(ms));
}

/**
 * Ask the browser not to evict our data (Safari can clear site storage after about a week of
 * non-use unless the site is installed to the Home Screen or storage is marked persistent).
 * Returns true if protected, false if the browser refused, null if unsupported.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

const KEY_LOCAL_AI = 'findnow.localAi';
/** Opt-in: on-device smart features download about 16 MB the first time they are used. Default off. */
export async function getLocalAi(): Promise<boolean> {
  return get(KEY_LOCAL_AI) === 'on';
}
export async function setLocalAi(on: boolean) {
  set(KEY_LOCAL_AI, on ? 'on' : 'off');
}
