// Which items are having their cut-out made right now (so a tile can show a small "working" hint).
import { useSyncExternalStore } from 'react';

const busy = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

export function setCutoutBusy(id: string, on: boolean) {
  const had = busy.has(id);
  if (on === had) return;
  if (on) busy.add(id); else busy.delete(id);
  version++;
  listeners.forEach((l) => l());
}

export function useCutoutBusy(id: string): boolean {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
    () => 0,
  );
  return busy.has(id);
}
