import * as Crypto from 'expo-crypto';

import { allFieldValues, ensureField, FIELD_TYPES, listAllFields, listFieldsForNode, setFieldValueRaw, type FieldType } from '@/db/fields';
import { rootOf } from '@/db/codes';
import { getAllNodes, getDescendants, getNode, getPath, createNode, pathLabel } from '@/db/nodes';
import { getDb, notifyDataChanged } from '@/db';
import { NODE_KINDS, type NodeKind, type NodeRow } from '@/db/types';

import { printHtml, shareTextFile, sharePdfFromHtml } from './files';
import { readPhotoBase64, writePhotoFromBase64 } from './photos';
import { setLastBackup } from './settings';
import { nodeQrPayload, qrSvg } from './qr';

export const FORMAT = 'findnow-inventory';
export const VERSION = 2;

type ExportNode = {
  id: string;
  parent_id: string | null;
  kind: NodeKind;
  name: string;
  notes: string | null;
  qty: number;
  sort: number;
  created_at: number;
  tags: string[];
  updated_at?: number;
  /** Typed custom field values, keyed by the field id listed in the file's `fields`. */
  attrs?: Record<string, string>;
  /** Inline base64 photo (v1 files and the lightweight JSON export). */
  photo_b64?: string;
  /** Path of the photo file inside a backup zip (v2 bundle). */
  photo?: string;
  /** Path of the cut-out PNG inside a backup zip. */
  cutout?: string;
  status?: string;
  last_seen_at?: number | null;
  expires_at?: number | null;
  code?: string | null;
  color?: string | null;
  lent_to?: string | null;
  lent_at?: number | null;
  lent_due?: number | null;
};

export type ExportNode_ = ExportNode;
export type ExportField = { id: string; name: string; type: FieldType };
export type ExportFile = { format: typeof FORMAT; version: number; exported_at: number; fields?: ExportField[]; nodes: ExportNode[] };

async function tagsByNode(): Promise<Map<string, string[]>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ node_id: string; tag: string }>('SELECT node_id, tag FROM tags');
  const m = new Map<string, string[]>();
  for (const r of rows) {
    const arr = m.get(r.node_id) ?? [];
    arr.push(r.tag);
    m.set(r.node_id, arr);
  }
  return m;
}

function safeName(s: string) {
  return (s || 'Boxy').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'Find-Now';
}

const writeAndShare = shareTextFile;

/** Everything needed to write an export: the nodes (as plain text fields) and their rows. */
export async function collectExport(rootId: string | null): Promise<{ title: string; rows: NodeRow[]; nodes: ExportNode[]; fields: ExportField[] }> {
  const tags = await tagsByNode();
  let rows: NodeRow[];
  let title = 'Inventory';
  if (rootId === null) {
    rows = await getAllNodes();
  } else {
    const root = await getNode(rootId);
    if (!root) throw new Error('Not found');
    title = root.name;
    rows = [root, ...(await getDescendants(rootId))];
  }
  const nodes: ExportNode[] = rows.map((n) => ({
    id: n.id,
    parent_id: rootId !== null && n.id === rootId ? null : n.parent_id,
    kind: n.kind,
    name: n.name,
    notes: n.notes,
    qty: n.qty,
    sort: n.sort,
    created_at: n.created_at,
    updated_at: n.updated_at,
    status: n.status,
    last_seen_at: n.last_seen_at,
    expires_at: n.expires_at,
    code: n.code,
    color: n.color,
    lent_to: n.lent_to,
    lent_at: n.lent_at,
    lent_due: n.lent_due,
    tags: tags.get(n.id) ?? [],
  }));
  const defs = rootId === null ? await listAllFields() : await listFieldsForNode(rootId);
  const fields: ExportField[] = defs.map((d) => ({ id: d.id, name: d.name, type: d.type }));
  if (fields.length) {
    const values = await allFieldValues();
    const known = new Set(fields.map((f) => f.id));
    nodes.forEach((n) => {
      const v = values.get(n.id);
      if (!v) return;
      const attrs: Record<string, string> = {};
      for (const [fid, val] of Object.entries(v)) if (known.has(fid)) attrs[fid] = val;
      if (Object.keys(attrs).length) n.attrs = attrs;
    });
  }
  return { title, rows, nodes, fields };
}

export function exportFileName(title: string, ext: string) {
  return `${safeName(title)}.${ext}`;
}

/** Share a whole inventory (rootId null) or one box/room with everything inside it, as one JSON file. */
export async function shareInventoryJson(rootId: string | null, includePhotos: boolean) {
  const { title, rows, nodes, fields } = await collectExport(rootId);
  if (includePhotos) {
    for (let i = 0; i < rows.length; i++) {
      const uri = rows[i].photo_uri;
      if (!uri) continue;
      const b64 = await readPhotoBase64(uri);
      if (b64) nodes[i].photo_b64 = b64;
    }
  }
  const payload: ExportFile = { format: FORMAT, version: VERSION, exported_at: Date.now(), fields, nodes };
  await writeAndShare(`${safeName(title)}.boxy.json`, JSON.stringify(payload), 'application/json', 'public.json');
  if (rootId === null && includePhotos) await setLastBackup(Date.now());
  return nodes.length;
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function shareInventoryCsv(rootId: string | null) {
  const tags = await tagsByNode();
  const all = await getAllNodes();
  const byId = new Map(all.map((n) => [n.id, n]));
  let nodes = all;
  let title = 'Inventory';
  if (rootId !== null) {
    const root = byId.get(rootId);
    if (!root) throw new Error('Not found');
    title = root.name;
    nodes = [root, ...(await getDescendants(rootId))];
  }
  const pathOf = (n: NodeRow) => {
    const parts: string[] = [];
    let cur: NodeRow | undefined = n;
    let guard = 0;
    while (cur && guard++ < 64) {
      parts.unshift(cur.name || 'Untitled');
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    return parts.join(' > ');
  };
  const allDefs = await listAllFields();
  const fieldNames = Array.from(new Set(allDefs.map((d) => d.name)));
  const byFieldId = new Map(allDefs.map((d) => [d.id, d.name]));
  const values = await allFieldValues();
  const header = ['path', 'name', 'kind', 'quantity', 'tags', 'notes', 'id', ...fieldNames];
  const lines = [header.map(csvCell).join(',')];
  for (const n of nodes) {
    lines.push(
      (() => {
        const own: Record<string, string> = {};
        for (const [fid, v] of Object.entries(values.get(n.id) ?? {})) own[byFieldId.get(fid) ?? ''] = v;
        return [pathOf(n), n.name, n.kind, n.qty, (tags.get(n.id) ?? []).join('; '), n.notes, n.id, ...fieldNames.map((f) => own[f] ?? '')].map(csvCell).join(',');
      })(),
    );
  }
  await writeAndShare(`${safeName(title)}.csv`, lines.join('\n'), 'text/csv', 'public.comma-separated-values-text');
  return nodes.length;
}

/**
 * Add the nodes of an export under `parentId`. `photoFor` turns an export node's photo into a stored
 * photo path (inline base64 for v1 / lightweight JSON, a file inside the zip for bundles).
 */
export async function applyImport(
  data: ExportFile,
  parentId: string | null,
  photoFor: (n: ExportNode) => Promise<string | null>,
  cutoutFor?: (n: ExportNode) => Promise<string | null>,
): Promise<number> {
  if (data.format !== FORMAT || !Array.isArray(data.nodes)) throw new Error('That is not a Boxy inventory file.');

  const idMap = new Map<string, string>();
  for (const n of data.nodes) idMap.set(n.id, Crypto.randomUUID());
  // Parents before children.
  const ordered: ExportNode[] = [];
  const seen = new Set<string>();
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const visit = (n: ExportNode, depth = 0) => {
    if (seen.has(n.id) || depth > 64) return;
    if (n.parent_id && byId.has(n.parent_id)) visit(byId.get(n.parent_id)!, depth + 1);
    seen.add(n.id);
    ordered.push(n);
  };
  data.nodes.forEach((n) => visit(n));

  let added = 0;
  for (const n of ordered) {
    const kind = (NODE_KINDS as readonly string[]).includes(n.kind) ? n.kind : 'item';
    const photo = await photoFor(n);
    const cutout = cutoutFor ? await cutoutFor(n) : null;
    await createNode(
      {
        parent_id: n.parent_id && idMap.has(n.parent_id) ? idMap.get(n.parent_id)! : parentId,
        kind,
        name: n.name ?? '',
        notes: n.notes,
        qty: n.qty,
        photo_uri: photo,
        cutout_uri: cutout,
        tags: n.tags ?? [],
      },
      { id: idMap.get(n.id)!, silent: true },
    );
    // Keep the tracking state and original dates from the backup.
    const db0 = await getDb();
    await db0.runAsync('UPDATE nodes SET status = ?, last_seen_at = ?, expires_at = ?, created_at = ?, updated_at = ?, color = ?, lent_to = ?, lent_at = ?, lent_due = ? WHERE id = ?', [
      ['active', 'lent', 'moved', 'expired', 'gone'].includes(n.status ?? '') ? n.status! : 'active',
      n.last_seen_at ?? n.updated_at ?? n.created_at,
      n.expires_at ?? null,
      n.created_at,
      n.updated_at ?? n.created_at,
      n.color ?? null,
      n.lent_to ?? null,
      n.lent_at ?? null,
      n.lent_due ?? null,
      idMap.get(n.id)!,
    ]);
    if (n.code) await db0.runAsync('UPDATE nodes SET code = ? WHERE id = ?', [n.code, idMap.get(n.id)!]);
    added += 1;
  }
  // Typed fields: find or create each field inside the place the node now lives in.
  const defsById = new Map((data.fields ?? []).map((f) => [f.id, f]));
  const db = await getDb();
  for (const n of ordered) {
    if (!n.attrs) continue;
    const newId = idMap.get(n.id)!;
    const root = await rootOf(db, newId);
    if (!root) continue;
    for (const [fid, raw] of Object.entries(n.attrs)) {
      const f = defsById.get(fid);
      if (!f || !(FIELD_TYPES as readonly string[]).includes(f.type)) continue;
      try {
        await setFieldValueRaw(newId, await ensureField(root, f.name, f.type), String(raw));
      } catch {
        // a clash we cannot resolve: skip this value, keep importing
      }
    }
  }
  notifyDataChanged();
  return added;
}

/** Import a text file (.findnow.json). Zip backups are handled in bundle.ts, which falls back to this. */
export async function importJsonText(text: string, parentId: string | null): Promise<number> {
  let data: ExportFile;
  try {
    data = JSON.parse(text) as ExportFile;
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  return applyImport(data, parentId, async (n) => (n.photo_b64 ? writePhotoFromBase64(n.photo_b64) : null));
}

// ---------- QR labels ----------

export type LabelSpec = { id: string; name: string; path: string; code?: string | null };

export type LabelSize = 'small' | 'medium' | 'large';
export type LabelLayout = 'grid' | 'row' | 'single';
export const LABEL_LAYOUTS: Record<LabelLayout, string> = {
  grid: 'Sheet (grid)',
  row: 'Strip (one per row)',
  single: 'One per page',
};
export type LabelOptions = { size: LabelSize; copies: number; layout?: LabelLayout };
export const LABEL_SIZES: Record<LabelSize, { title: string; w: number; h: number; qr: number; name: number; path: number }> = {
  small: { title: 'Small 62×29 mm', w: 62, h: 29, qr: 22, name: 11, path: 6.5 },
  medium: { title: 'Medium 90×38 mm', w: 90, h: 38, qr: 30, name: 15, path: 8.5 },
  large: { title: 'Large 100×60 mm', w: 100, h: 60, qr: 46, name: 20, path: 10 },
};

export async function labelSpecFor(id: string): Promise<LabelSpec | null> {
  if (!id) return null;
  const path = await getPath(id);
  const node = path[path.length - 1];
  if (!node) return null;
  return { id, name: node.name || 'Untitled', path: pathLabel(path, false), code: node.code };
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

export function labelsHtml(labels: LabelSpec[], opts: LabelOptions = { size: 'medium', copies: 1 }): string {
  const z = LABEL_SIZES[opts.size];
  const copies = Math.min(20, Math.max(1, Math.round(opts.copies) || 1));
  const layout = opts.layout ?? 'grid';
  const cells = labels
    .flatMap((l) => Array.from({ length: copies }, () => l))
    .map(
      (l) => `<div class="label">
        <div class="qr">${qrSvg(nodeQrPayload(l.id), 8, 1)}</div>
        <div class="txt">${l.code ? `<div class="code">${esc(l.code)}</div>` : ''}<div class="name">${esc(l.name)}</div><div class="path">${esc(l.path)}</div></div>
      </div>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { ${layout === 'single' ? `size: ${z.w}mm ${z.h}mm; margin: 0` : 'margin: 10mm'}; }
    body { font-family: -apple-system, Helvetica, Arial, sans-serif; margin: 0; }
    .grid { display: flex; ${layout === 'row' ? 'flex-direction: column; gap: 0' : layout === 'single' ? 'flex-direction: column; gap: 0' : 'flex-wrap: wrap; gap: 4mm'}; }
    .label { width: ${z.w}mm; height: ${z.h}mm; border: 1px solid #999; border-radius: 3mm; padding: 2.5mm;
      display: flex; align-items: center; gap: 3mm; box-sizing: border-box; page-break-inside: avoid; overflow: hidden;${layout === 'single' ? ' border: none; border-radius: 0; page-break-after: always;' : ''} }
    .qr { width: ${z.qr}mm; height: ${z.qr}mm; flex: none; } .qr svg { width: 100%; height: 100%; }
    .code { font-size: ${z.name + 3}pt; font-weight: 800; letter-spacing: .5pt; line-height: 1; }
    .name { font-size: ${z.name}pt; font-weight: 700; line-height: 1.15; word-break: break-word; }
    .path { font-size: ${z.path}pt; color: #555; margin-top: 1.5mm; word-break: break-word; }
  </style></head><body><div class="grid">${cells}</div></body></html>`;
}

export async function printLabels(labels: LabelSpec[], opts?: LabelOptions) {
  await printHtml(labelsHtml(labels, opts));
}

export async function shareLabelsPdf(labels: LabelSpec[], opts?: LabelOptions) {
  await sharePdfFromHtml(labelsHtml(labels, opts));
}

/** Label specs for a node (or, with null, everything) and every place/box inside it. Items only when asked. */
export async function labelSpecsForSubtree(rootId: string | null, includeItems = false): Promise<LabelSpec[]> {
  let nodes: NodeRow[];
  if (rootId === null) nodes = await getAllNodes();
  else {
    const root = await getNode(rootId);
    if (!root) return [];
    nodes = [root, ...(await getDescendants(rootId))];
  }
  nodes = nodes.filter((n) => includeItems || n.kind !== 'item');
  const specs: LabelSpec[] = [];
  for (const n of nodes) {
    const sp = await labelSpecFor(n.id);
    if (sp) specs.push(sp);
  }
  return specs;
}
