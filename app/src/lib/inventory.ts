// The whole inventory in memory, so search and filters answer on the same frame as the keystroke.
// A home inventory is thousands of rows at most; loading them once and re-loading after writes is cheap.
import { useEffect, useState } from 'react';

import { getDb, subscribeData } from '@/db';
import type { NodeKind, NodeRow } from '@/db/types';

export type InvNode = NodeRow & {
  tags: string[];
  /** Ancestor ids from the top-level place down to the parent. */
  ancestors: string[];
  child_count: number;
  /** Lower-cased haystack for matching. */
  hay: string;
  nameLower: string;
};

export type Inventory = {
  list: InvNode[];
  byId: Map<string, InvNode>;
  children: Map<string | null, InvNode[]>;
  loadedAt: number;
};

const EMPTY: Inventory = { list: [], byId: new Map(), children: new Map(), loadedAt: 0 };

export async function loadInventory(): Promise<Inventory> {
  const db = await getDb();
  const [rows, tagRows, fieldRows] = await Promise.all([
    db.getAllAsync<NodeRow>('SELECT * FROM nodes WHERE deleted_at IS NULL ORDER BY sort ASC, created_at ASC'),
    db.getAllAsync<{ node_id: string; tag: string }>('SELECT node_id, tag FROM tags'),
    db.getAllAsync<{ node_id: string; value: string | null }>('SELECT node_id, value FROM field_values WHERE value IS NOT NULL'),
  ]);
  const tags = new Map<string, string[]>();
  for (const t of tagRows) (tags.get(t.node_id) ?? tags.set(t.node_id, []).get(t.node_id)!).push(t.tag);
  const fields = new Map<string, string[]>();
  for (const f of fieldRows) if (f.value) (fields.get(f.node_id) ?? fields.set(f.node_id, []).get(f.node_id)!).push(f.value);

  const byId = new Map<string, InvNode>();
  const children = new Map<string | null, InvNode[]>();
  const list: InvNode[] = rows.map((r) => ({
    ...r,
    tags: tags.get(r.id) ?? [],
    ancestors: [],
    child_count: 0,
    hay: '',
    nameLower: (r.name || '').toLowerCase(),
  }));
  for (const n of list) byId.set(n.id, n);
  for (const n of list) {
    const key = n.parent_id && byId.has(n.parent_id) ? n.parent_id : null;
    (children.get(key) ?? children.set(key, []).get(key)!).push(n);
  }
  for (const n of list) {
    n.child_count = children.get(n.id)?.length ?? 0;
    const chain: string[] = [];
    let p = n.parent_id ? byId.get(n.parent_id) : undefined;
    let guard = 0;
    while (p && guard++ < 64) {
      chain.unshift(p.id);
      p = p.parent_id ? byId.get(p.parent_id) : undefined;
    }
    n.ancestors = chain;
    n.hay = [n.name, n.code ?? '', n.notes ?? '', n.tags.join(' '), (fields.get(n.id) ?? []).join(' ')].join(' \n ').toLowerCase();
  }
  return { list, byId, children, loadedAt: Date.now() };
}

let cached: Inventory | null = null;
let inflight: Promise<Inventory> | null = null;
function refresh(): Promise<Inventory> {
  inflight ??= loadInventory().then((inv) => {
    cached = inv;
    inflight = null;
    return inv;
  }, (e) => {
    inflight = null;
    throw e;
  });
  return inflight;
}

/** The live inventory. Starts from the last known copy so screens render instantly, then refreshes after any write. */
export function useInventory(): { inv: Inventory; ready: boolean } {
  const [state, setState] = useState<{ inv: Inventory; ready: boolean }>(() => ({ inv: cached ?? EMPTY, ready: !!cached }));
  useEffect(() => {
    let alive = true;
    const run = () => {
      refresh().then((inv) => alive && setState({ inv, ready: true })).catch((e) => console.warn('inventory load failed', e));
    };
    run();
    const off = subscribeData(() => {
      inflight = null;
      run();
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}

export function pathOf(inv: Inventory, n: InvNode): InvNode[] {
  return [...n.ancestors.map((id) => inv.byId.get(id)!).filter(Boolean), n];
}

export type ViewFilter = 'all' | 'areas' | 'storage' | 'items';
export const VIEW_LABEL: Record<ViewFilter, string> = { all: 'All', areas: 'Areas', storage: 'Storage', items: 'Items' }
export const VIEW_KEY: Record<ViewFilter, string> = { all: 'view.all', areas: 'view.areas', storage: 'view.storage', items: 'view.items' };
const KIND_OF: Record<ViewFilter, NodeKind[] | null> = {
  all: null,
  areas: ['room'],
  storage: ['furniture', 'container'],
  items: ['item'],
};
export function matchesView(n: InvNode, v: ViewFilter): boolean {
  const k = KIND_OF[v];
  return !k || k.includes(n.kind);
}

export type HomeSort = 'added' | 'modified' | 'name' | 'seen' | 'expiry' | 'manual';
export const HOME_SORT_LABEL: Record<HomeSort, string> = {
  added: 'Date added',
  modified: 'Date modified',
  seen: 'Last seen',
  name: 'Name A–Z',
  expiry: 'Expiring soonest',
  manual: 'My order',
};

export function sortNodes(nodes: InvNode[], sort: HomeSort): InvNode[] {
  const a = [...nodes];
  switch (sort) {
    case 'added': return a.sort((x, y) => y.created_at - x.created_at);
    case 'modified': return a.sort((x, y) => y.updated_at - x.updated_at);
    case 'seen': return a.sort((x, y) => (x.last_seen_at ?? 0) - (y.last_seen_at ?? 0)); // longest unseen first
    case 'name': return a.sort((x, y) => x.nameLower.localeCompare(y.nameLower));
    case 'expiry': return a.sort((x, y) => (x.expires_at ?? Infinity) - (y.expires_at ?? Infinity));
    default: return a;
  }
}

// ---------------------------------------------------------------- search

function editDistance1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export type Hit = { node: InvNode; score: number };

export function searchInventory(inv: Inventory, query: string, view: ViewFilter = 'all', limit = 80): Hit[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const hits: Hit[] = [];
  for (const n of inv.list) {
    if (!matchesView(n, view)) continue;
    let score = 0;
    let ok = true;
    for (const t of tokens) {
      let s = 0;
      if (n.nameLower === t) s = 100;
      else if (n.nameLower.startsWith(t)) s = 70;
      else if (n.nameLower.includes(' ' + t)) s = 55;
      else if (n.nameLower.includes(t)) s = 35;
      else if (n.code && n.code.toLowerCase() === t) s = 80;
      else if (n.tags.some((g) => g.startsWith(t))) s = 28;
      else if (n.hay.includes(t)) s = 14;
      else if (t.length >= 4 && n.nameLower.split(/\s+/).some((w) => editDistance1(w, t))) s = 10; // a typo
      else {
        // matches somewhere up the tree ("kitchen" finds what is in the Kitchen)
        const inPath = n.ancestors.some((id) => inv.byId.get(id)?.nameLower.includes(t));
        if (inPath) s = 4;
      }
      if (!s) { ok = false; break; }
      score += s;
    }
    if (ok) hits.push({ node: n, score: score + (n.kind === 'item' ? 1 : 0) });
  }
  hits.sort((x, y) => y.score - x.score || y.node.updated_at - x.node.updated_at);
  return hits.slice(0, limit);
}

export type TreeRow = { node: InvNode; depth: number; hit: boolean };

/** Turn hits into an indented outline: each hit under its ancestors, shared ancestors shown once. */
export function hitsToOutline(inv: Inventory, hits: Hit[]): TreeRow[] {
  const hitIds = new Map(hits.map((h) => [h.node.id, h.score]));
  const included = new Set<string>();
  for (const h of hits) {
    included.add(h.node.id);
    for (const a of h.node.ancestors) included.add(a);
  }
  // best score of any hit in each subtree, to order siblings
  const best = new Map<string, number>();
  for (const h of hits) {
    for (const id of [...h.node.ancestors, h.node.id]) best.set(id, Math.max(best.get(id) ?? 0, h.score));
  }
  const rows: TreeRow[] = [];
  const walk = (parent: string | null, depth: number) => {
    const kids = (inv.children.get(parent) ?? []).filter((k) => included.has(k.id)).sort((a, b) => (best.get(b.id) ?? 0) - (best.get(a.id) ?? 0));
    for (const k of kids) {
      rows.push({ node: k, depth, hit: hitIds.has(k.id) });
      walk(k.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

export function expiryState(n: InvNode, now: number): 'expired' | 'soon' | null {
  if (!n.expires_at) return null;
  if (n.expires_at < now) return 'expired';
  if (n.expires_at - now < 14 * 86400000) return 'soon';
  return null;
}

// ------------------------------------------------------------ contents and lending

export type Stats = { items: number; boxes: number };
const statsCache = new WeakMap<Inventory, Map<string, Stats>>();

/** Everything underneath a node, counted once per inventory load: items, and boxes/furniture. */
export function contentStats(inv: Inventory, n: InvNode): Stats {
  let m = statsCache.get(inv);
  if (!m) statsCache.set(inv, (m = new Map()));
  const hit = m.get(n.id);
  if (hit) return hit;
  const s: Stats = { items: 0, boxes: 0 };
  for (const c of inv.children.get(n.id) ?? []) {
    if (c.kind === 'item') s.items += 1;
    else if (c.kind !== 'room') s.boxes += 1;
    if (c.child_count > 0) {
      const sub = contentStats(inv, c);
      s.items += sub.items;
      s.boxes += sub.boxes;
    }
  }
  m.set(n.id, s);
  return s;
}

/** Everything currently lent out, longest ago first, so the oldest loan is the first thing you see. */
export function lentList(inv: Inventory): InvNode[] {
  return inv.list.filter((n) => n.status === 'lent').sort((a, b) => (a.lent_at ?? a.updated_at) - (b.lent_at ?? b.updated_at));
}

/** First few child names, for the "what is inside" line. */
export function previewNames(inv: Inventory, n: InvNode, max = 3): { names: string[]; more: number } {
  const kids = inv.children.get(n.id) ?? [];
  return { names: kids.slice(0, max).map((k) => k.name || 'Untitled'), more: Math.max(0, kids.length - max) };
}
