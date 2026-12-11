import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

import { b64ToBytes, bytesToB64 } from './bytes';
import { FORMAT, VERSION, applyImport, collectExport, exportFileName, importJsonText, type ExportFile } from './exchange';
import { pickFileBytes, shareBinaryFile } from './files';
import { readPhotoBase64, writePhotoFromBase64 } from './photos';
import { setLastBackup } from './settings';

const README = `Boxy backup
================
inventory.json   Your places, boxes and items as plain text (JSON). Open it in any text editor.
photos/<id>.jpg  Your photos as ordinary image files. Each node's "photo" field points at one.
photos/<id>-cutout.png  The background-removed picture of an item, where there is one.

Import this file back through Boxy > Settings > Import. Nothing here needs Boxy to be readable.
`;

/**
 * Backup bundle: a zip with a readable inventory.json and the photos as real .jpg files.
 * Photos are already compressed, so they are stored without recompression.
 */
export async function exportBackupZip(rootId: string | null): Promise<number> {
  const { title, rows, nodes, fields } = await collectExport(rootId);
  const files: Zippable = {};
  for (let i = 0; i < rows.length; i++) {
    const uri = rows[i].photo_uri;
    if (!uri) continue;
    const b64 = await readPhotoBase64(uri);
    if (!b64) continue;
    const path = `photos/${rows[i].id}.jpg`;
    nodes[i].photo = path;
    files[path] = [b64ToBytes(b64), { level: 0 }];
  }
  for (let i = 0; i < rows.length; i++) {
    const uri = rows[i].cutout_uri;
    if (!uri) continue;
    const b64 = await readPhotoBase64(uri);
    if (!b64) continue;
    const path = `photos/${rows[i].id}-cutout.png`;
    nodes[i].cutout = path;
    files[path] = [b64ToBytes(b64), { level: 0 }];
  }
  const payload: ExportFile = { format: FORMAT, version: VERSION, exported_at: Date.now(), fields, nodes };
  files['inventory.json'] = strToU8(JSON.stringify(payload, null, 2));
  files['README.txt'] = strToU8(README);
  const zip = zipSync(files);
  await shareBinaryFile(exportFileName(title, 'boxy.zip'), zip, 'application/zip', 'public.zip-archive');
  if (rootId === null) await setLastBackup(Date.now());
  return nodes.length;
}

/** Import a backup zip, or a plain .boxy.json (or older .findnow.json) file. Returns how many nodes were added (0 if cancelled). */
export async function importBackupFile(parentId: string | null): Promise<number> {
  const f = await pickFileBytes();
  if (!f) return 0;
  const isZip = f.bytes.length > 3 && f.bytes[0] === 0x50 && f.bytes[1] === 0x4b;
  if (!isZip) return importJsonText(strFromU8(f.bytes), parentId);

  const entries = unzipSync(f.bytes);
  const inv = entries['inventory.json'];
  if (!inv) throw new Error('This zip has no inventory.json, so it is not a Boxy backup.');
  let data: ExportFile;
  try {
    data = JSON.parse(strFromU8(inv)) as ExportFile;
  } catch {
    throw new Error('inventory.json in this zip is not valid.');
  }
  return applyImport(data, parentId, async (n) => {
    const bytes = n.photo ? entries[n.photo] : undefined;
    if (bytes) return writePhotoFromBase64(bytesToB64(bytes));
    if (n.photo_b64) return writePhotoFromBase64(n.photo_b64);
    return null;
  }, async (n) => {
    const bytes = n.cutout ? entries[n.cutout] : undefined;
    return bytes ? writePhotoFromBase64(bytesToB64(bytes), 'png') : null;
  });
}
