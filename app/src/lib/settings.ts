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
