import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { getAllNodes, getDescendants, getNode, getPath, createNode, pathLabel } from '@/db/nodes';
import { getDb, notifyDataChanged } from '@/db';
import { NODE_KINDS, type NodeKind, type NodeRow } from '@/db/types';

import { readPhotoBase64, writePhotoFromBase64 } from './photos';
import { nodeQrPayload, qrSvg } from './qr';

const FORMAT = 'findnow-inventory';
const VERSION = 1;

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
  photo_b64?: string;
};

type ExportFile = { format: typeof FORMAT; version: number; exported_at: number; nodes: ExportNode[] };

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
  return (s || 'Find Now').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'Find-Now';
}

async function writeAndShare(fileName: string, contents: string, mimeType: string, uti: string) {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(contents);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: fileName });
}

/** Share a whole inventory (rootId null) or one box/room with everything inside it. */
export async function shareInventoryJson(rootId: string | null, includePhotos: boolean) {
  const tags = await tagsByNode();
  let nodes: NodeRow[];
  let title = 'Inventory';
  if (rootId === null) {
    nodes = await getAllNodes();
  } else {
    const root = await getNode(rootId);
    if (!root) throw new Error('Not found');
    title = root.name;
    nodes = [root, ...(await getDescendants(rootId))];
  }
  const out: ExportNode[] = [];
  for (const n of nodes) {
    const item: ExportNode = {
      id: n.id,
      parent_id: rootId !== null && n.id === rootId ? null : n.parent_id,
      kind: n.kind,
      name: n.name,
      notes: n.notes,
      qty: n.qty,
      sort: n.sort,
      created_at: n.created_at,
      tags: tags.get(n.id) ?? [],
    };
    if (includePhotos && n.photo_uri) {
      const b64 = await readPhotoBase64(n.photo_uri);
      if (b64) item.photo_b64 = b64;
    }
    out.push(item);
  }
  const payload: ExportFile = { format: FORMAT, version: VERSION, exported_at: Date.now(), nodes: out };
  await writeAndShare(
    `${safeName(title)}.findnow.json`,
    JSON.stringify(payload),
    'application/json',
    'public.json',
  );
  return out.length;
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
  const header = ['path', 'name', 'kind', 'quantity', 'tags', 'notes', 'id'];
  const lines = [header.join(',')];
  for (const n of nodes) {
    lines.push(
      [pathOf(n), n.name, n.kind, n.qty, (tags.get(n.id) ?? []).join('; '), n.notes, n.id].map(csvCell).join(','),
    );
  }
  await writeAndShare(`${safeName(title)}.csv`, lines.join('\n'), 'text/csv', 'public.comma-separated-values-text');
  return nodes.length;
}

/** Pick a .findnow.json file and import it under `parentId` (null = top level). Returns how many nodes were added. */
export async function importInventoryJson(parentId: string | null): Promise<number> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'public.json', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return 0;
  const text = await new File(res.assets[0].uri).text();
  let data: ExportFile;
  try {
    data = JSON.parse(text) as ExportFile;
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (data.format !== FORMAT || !Array.isArray(data.nodes)) throw new Error('That is not a Find Now inventory file.');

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
    const photo = n.photo_b64 ? writePhotoFromBase64(n.photo_b64) : null;
    await createNode(
      {
        parent_id: n.parent_id && idMap.has(n.parent_id) ? idMap.get(n.parent_id)! : parentId,
        kind,
        name: n.name ?? '',
        notes: n.notes,
        qty: n.qty,
        photo_uri: photo,
        tags: n.tags ?? [],
      },
      { id: idMap.get(n.id)!, silent: true },
    );
    added += 1;
  }
  notifyDataChanged();
  return added;
}

// ---------- QR labels ----------

export type LabelSpec = { id: string; name: string; path: string };

export async function labelSpecFor(id: string): Promise<LabelSpec | null> {
  const path = await getPath(id);
  const node = path[path.length - 1];
  if (!node) return null;
  return { id, name: node.name || 'Untitled', path: pathLabel(path, false) };
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

export function labelsHtml(labels: LabelSpec[]): string {
  const cells = labels
    .map(
      (l) => `<div class="label">
        <div class="qr">${qrSvg(nodeQrPayload(l.id), 8, 1)}</div>
        <div class="txt"><div class="name">${esc(l.name)}</div><div class="path">${esc(l.path)}</div></div>
      </div>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { margin: 12mm; }
    body { font-family: -apple-system, Helvetica, Arial, sans-serif; margin: 0; }
    .grid { display: flex; flex-wrap: wrap; gap: 6mm; }
    .label { width: 90mm; height: 38mm; border: 1px solid #999; border-radius: 3mm; padding: 3mm;
      display: flex; align-items: center; gap: 4mm; box-sizing: border-box; page-break-inside: avoid; }
    .qr { width: 30mm; height: 30mm; flex: none; } .qr svg { width: 100%; height: 100%; }
    .name { font-size: 15pt; font-weight: 700; line-height: 1.15; word-break: break-word; }
    .path { font-size: 8.5pt; color: #555; margin-top: 2mm; word-break: break-word; }
  </style></head><body><div class="grid">${cells}</div></body></html>`;
}

export async function printLabels(labels: LabelSpec[]) {
  await Print.printAsync({ html: labelsHtml(labels) });
}

export async function shareLabelsPdf(labels: LabelSpec[]) {
  const { uri } = await Print.printToFileAsync({ html: labelsHtml(labels) });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  }
}

/** Label specs for a node and every container/furniture/room inside it. */
export async function labelSpecsForSubtree(rootId: string, includeItems = false): Promise<LabelSpec[]> {
  const root = await getNode(rootId);
  if (!root) return [];
  const nodes = [root, ...(await getDescendants(rootId))].filter((n) => includeItems || n.kind !== 'item');
  const specs: LabelSpec[] = [];
  for (const n of nodes) {
    const s = await labelSpecFor(n.id);
    if (s) specs.push(s);
  }
  return specs;
}
