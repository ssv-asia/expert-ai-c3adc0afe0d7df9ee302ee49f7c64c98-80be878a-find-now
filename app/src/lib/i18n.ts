import { useMemo, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { EN, LANGS } from './i18n-strings';

export { LANGS };
const KEY = 'findnow.lang';

function read(): string | null {
  try { return globalThis.localStorage?.getItem(KEY) ?? null; } catch { return null; }
}
function write(v: string) {
  try { globalThis.localStorage?.setItem(KEY, v); } catch { /* private mode */ }
}
/** Map a browser language tag (en-CA, zh-HK, fil-PH, pa-IN) to one of ours. */
function match(tag: string): string | null {
  const t = String(tag).toLowerCase();
  if (/^zh-(hk|tw|mo|hant)/.test(t) || t === 'yue' || t.startsWith('yue-')) return 'zh-Hant';
  if (t.startsWith('fil') || t.startsWith('tl')) return 'tl';
  const base = t.split('-')[0];
  return LANGS.find((l) => l.code.toLowerCase() === base)?.code ?? null;
}
function detect(): string {
  const saved = read();
  if (saved && LANGS.some((l) => l.code === saved)) return saved;
  const prefs: string[] = (globalThis.navigator?.languages as string[] | undefined) ?? [globalThis.navigator?.language ?? 'en'];
  for (const p of prefs) {
    const m = match(p);
    if (m) return m;
  }
  return 'en';
}

let current = detect();
const listeners = new Set<() => void>();

function applyDocument() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const l = LANGS.find((x) => x.code === current);
  document.documentElement.lang = current;
  document.documentElement.dir = l?.rtl ? 'rtl' : 'ltr';
}
applyDocument();

export function getLang() { return current; }
export function setLang(code: string) {
  if (!LANGS.some((l) => l.code === code) || code === current) return;
  current = code;
  write(code);
  applyDocument();
  listeners.forEach((f) => f());
}
export function useLang(): string {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => current, () => 'en');
}

function translate(lang: string, key: string, vars?: Record<string, string | number>): string {
  const d = LANGS.find((l) => l.code === lang)?.dict;
  let s = d?.[key] ?? EN[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.replace(`{${k}}`, String(vars[k]));
  return s;
}
/** Translate outside components (menus and toasts built on demand). */
export function tr(key: string, vars?: Record<string, string | number>) { return translate(current, key, vars); }
/** Translator bound to the current language; a new function when the language changes so memoised UI re-renders. */
export function useT() {
  const lang = useLang();
  return useMemo(() => (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

const SEEN = 'findnow.onboarded';
export function onboardingSeen(): boolean {
  try { return !globalThis.localStorage || globalThis.localStorage.getItem(SEEN) === '1'; } catch { return true; }
}
export function markOnboardingSeen() {
  try { globalThis.localStorage?.setItem(SEEN, '1'); } catch { /* ignore */ }
}
