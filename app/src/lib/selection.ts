import { useSyncExternalStore } from 'react';

// Which rows are ticked in multi-select mode. Plain module state so every row and the action bar stay in step.
let ids: string[] = [];
let active = false;
const subs = new Set<() => void>();
let snap = { active, ids };
const emit = () => { snap = { active, ids }; subs.forEach((f) => f()); };

export const selection = {
  start(id: string) { active = true; ids = [id]; emit(); },
  toggle(id: string) {
    ids = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    if (!ids.length) active = false;
    emit();
  },
  set(next: string[]) { ids = next; active = next.length > 0; emit(); },
  clear() { if (!active && !ids.length) return; active = false; ids = []; emit(); },
};

export function useSelection() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => snap, () => snap);
}
