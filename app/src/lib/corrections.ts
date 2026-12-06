// Learns from corrections: when the suggested name is replaced by the person's own, the same suggestion
// is swapped for their wording next time. Stored on this device only.
const KEY = 'findnow.corrections';
const MAX = 200;

function load(): Record<string, string> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

const norm = (s: string) => s.trim().toLowerCase();

export function rememberCorrection(suggested: string | null | undefined, chosen: string) {
  const from = norm(suggested ?? '');
  const to = chosen.trim();
  if (!from || !to || to === 'Untitled' || norm(to) === from) return;
  try {
    const all = load();
    delete all[from]; // re-insert so the newest are kept when trimming
    all[from] = to;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete all[k];
    globalThis.localStorage?.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage unavailable: nothing to remember with
  }
}

/** The person's own wording for this suggestion, if they have corrected it before. */
export function applyCorrection(suggested: string): string {
  return load()[norm(suggested)] ?? suggested;
}
