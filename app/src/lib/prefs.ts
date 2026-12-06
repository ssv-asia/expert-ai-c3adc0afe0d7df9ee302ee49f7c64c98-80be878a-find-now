// Small per-device preferences (how the list looks, the app colour). Kept in browser storage; harmless if unavailable.
import { useSyncExternalStore } from 'react';

export type ViewMode = 'list' | 'detailed' | 'compact' | 'grid' | 'cards' | 'tree';
export const VIEW_MODES: ViewMode[] = ['list', 'detailed', 'compact', 'grid', 'cards', 'tree'];

/** App colour choices. 'ink' is the plain black/white default. */
export const APP_COLORS: Record<string, string | null> = {
  ink: null,
  blue: '#0A84FF',
  teal: '#14A5A5',
  green: '#2EAA55',
  orange: '#F08A00',
  red: '#E5484D',
  pink: '#E0488F',
  purple: '#8E5BE0',
};

export type Appearance = 'dark' | 'light' | 'system';
export type SortKey = 'name' | 'added' | 'modified' | 'seen';
type Prefs = { view: ViewMode; appColor: string; theme: string; appearance: Appearance; searchPos: 'bottom' | 'top'; sortKey: SortKey; sortRev: boolean };
const KEY = 'boxy.prefs';
const DEFAULTS: Prefs = { view: 'list', appColor: 'ink', theme: 'classic', appearance: 'system', searchPos: 'bottom', sortKey: 'name', sortRev: false };

function load(): Prefs {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    return { ...DEFAULTS, ...(v && typeof v === 'object' ? v : {}) };
  } catch {
    return DEFAULTS;
  }
}
let current = load();
const subs = new Set<() => void>();

export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  current = { ...current, [k]: v };
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(current)); } catch { /* ignore */ }
  subs.forEach((f) => f());
}
export function usePrefs(): Prefs {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => current, () => DEFAULTS);
}
