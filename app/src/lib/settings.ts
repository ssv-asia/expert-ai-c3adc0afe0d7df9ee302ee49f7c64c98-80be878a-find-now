import * as SecureStore from 'expo-secure-store';

const KEY_API = 'findnow.anthropicKey';
const KEY_AUTO = 'findnow.autoSuggest';

export async function getApiKey(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY_API);
  } catch {
    return null;
  }
}

export async function setApiKey(key: string | null) {
  if (!key) await SecureStore.deleteItemAsync(KEY_API);
  else await SecureStore.setItemAsync(KEY_API, key.trim());
}

export async function getAutoSuggest(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(KEY_AUTO)) !== 'off';
  } catch {
    return true;
  }
}

export async function setAutoSuggest(on: boolean) {
  await SecureStore.setItemAsync(KEY_AUTO, on ? 'on' : 'off');
}

const KEY_BACKUP = 'findnow.lastBackup';

export async function getLastBackup(): Promise<number | null> {
  try {
    const v = await SecureStore.getItemAsync(KEY_BACKUP);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

export async function setLastBackup(ms: number) {
  try {
    await SecureStore.setItemAsync(KEY_BACKUP, String(ms));
  } catch {
    // not critical
  }
}

/** Native app data is not evicted like browser storage, so there is nothing to request. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  return null;
}

export async function getLocalAi(): Promise<boolean> {
  return false;
}
export async function setLocalAi(_on: boolean) {}
