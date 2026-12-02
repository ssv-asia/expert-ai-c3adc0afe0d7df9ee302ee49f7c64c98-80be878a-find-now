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
