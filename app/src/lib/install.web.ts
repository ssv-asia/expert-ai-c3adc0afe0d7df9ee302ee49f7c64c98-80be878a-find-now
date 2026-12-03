// "Add to Home Screen" help. Android and desktop Chrome can install straight from a button; iPhone and iPad have no
// such API, so we explain the Share-sheet steps. Installing matters on iPhone: Safari clears the saved data of sites
// that are not opened for a week, but never that of a Home Screen app.
import { useSyncExternalStore } from 'react';

import { isIOSWeb, isStandalone } from './device';

let deferred: any = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((s) => s());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep the browser's own banner quiet; the Settings row offers it instead
    deferred = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

export type InstallState = 'installed' | 'prompt' | 'ios' | 'none';
const state = (): InstallState => (isStandalone() ? 'installed' : deferred ? 'prompt' : isIOSWeb ? 'ios' : 'none');
let snapshot: InstallState = state();
const get = () => {
  const s = state();
  if (s !== snapshot) snapshot = s;
  return snapshot;
};

export function useInstallState(): InstallState {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, get, () => 'none');
}

export async function promptInstall(): Promise<void> {
  if (!deferred) return;
  deferred.prompt();
  await deferred.userChoice?.catch(() => {});
  deferred = null;
  notify();
}
