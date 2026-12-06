// Web: localStorage. Weaker than the iOS Keychain; fine for test builds, disclose before release.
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
  return get(KEY_LOCAL_AI) !== 'off';
}
export async function setLocalAi(on: boolean) {
  set(KEY_LOCAL_AI, on ? 'on' : 'off');
}

const KEY_SHARP = 'findnow.sharpCutouts';
const KEY_SHARP_RUNNING = 'findnow.sharpRunning';

/** Sharper cut-outs use a bigger model (48 MB download, ~1 GB of memory while it works). On unless the user or a crash turned it off. */
export function sharpCutoutsOn(): boolean {
  try {
    return localStorage.getItem(KEY_SHARP) !== 'off';
  } catch {
    return true;
  }
}
export async function getSharpCutouts(): Promise<boolean> {
  return sharpCutoutsOn();
}
export async function setSharpCutouts(on: boolean) {
  try {
    localStorage.setItem(KEY_SHARP, on ? 'on' : 'off');
    localStorage.removeItem(KEY_SHARP_RUNNING);
  } catch {
    // not critical
  }
}
/** Crash guard: if the page died while the big model was running (a phone ran out of memory), switch it off for good. */
export function beginSharpRun(): boolean {
  try {
    if (localStorage.getItem(KEY_SHARP_RUNNING)) {
      localStorage.setItem(KEY_SHARP, 'off');
      localStorage.removeItem(KEY_SHARP_RUNNING);
      return false;
    }
    if (localStorage.getItem(KEY_SHARP) === 'off') return false;
    localStorage.setItem(KEY_SHARP_RUNNING, String(Date.now()));
  } catch {
    // storage unavailable: just run
  }
  return true;
}
export function endSharpRun() {
  try {
    localStorage.removeItem(KEY_SHARP_RUNNING);
  } catch {
    // not critical
  }
}

const KEY_AUTO_CUT = 'findnow.autoCutout';
/** Cut out new photos automatically (default on). Each item can still be cut out, refined or reverted by hand. */
export async function getAutoCutout(): Promise<boolean> {
  return get(KEY_AUTO_CUT) !== 'off';
}
export async function setAutoCutout(on: boolean) {
  set(KEY_AUTO_CUT, on ? 'on' : 'off');
}
