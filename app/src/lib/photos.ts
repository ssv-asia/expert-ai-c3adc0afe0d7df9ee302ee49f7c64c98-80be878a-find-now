import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';


const PHOTO_DIR = 'photos';

function photosDir(): Directory {
  const dir = new Directory(Paths.document, PHOTO_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Resolve a stored relative path to a file:// URI usable by <Image>. */
export function photoUrl(rel: string | null | undefined): string | undefined {
  if (!rel) return undefined;
  return new File(Paths.document, rel).uri;
}

/** Resize + compress a captured/picked image and persist it. Returns the relative path. */
export async function savePhoto(sourceUri: string, maxEdge = 1600): Promise<string> {
  const ctx = ImageManipulator.manipulate(sourceUri);
  ctx.resize({ width: maxEdge });
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const rel = `${PHOTO_DIR}/${Crypto.randomUUID()}.jpg`;
  const dir = photosDir();
  const src = new File(out.uri);
  src.move(new File(dir, rel.split('/')[1]));
  return rel;
}

/** Small base64 JPEG for sending to a vision model. */
export async function makeBase64Thumb(sourceUri: string, maxEdge = 768): Promise<string> {
  const ctx = ImageManipulator.manipulate(sourceUri);
  ctx.resize({ width: maxEdge });
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  if (!out.base64) throw new Error('No base64 produced');
  return out.base64;
}

export function deletePhotoFile(rel: string | null | undefined) {
  if (!rel) return;
  try {
    const f = new File(Paths.document, rel);
    if (f.exists) f.delete();
  } catch {
    // ignore
  }
}

export async function readPhotoBase64(rel: string): Promise<string | null> {
  try {
    const f = new File(Paths.document, rel);
    if (!f.exists) return null;
    return await f.base64();
  } catch {
    return null;
  }
}

export async function writePhotoFromBase64(b64: string, ext: 'jpg' | 'png' = 'jpg'): Promise<string> {
  const rel = `${PHOTO_DIR}/${Crypto.randomUUID()}.${ext}`;
  const dir = photosDir();
  const f = new File(dir, rel.split('/')[1]);
  f.create({ overwrite: true });
  f.write(b64, { encoding: 'base64' });
  return rel;
}

/** Hook form of photoUrl so screens work the same on native (sync) and web (async from IndexedDB). */
export function usePhotoUri(rel: string | null | undefined): string | undefined {
  return photoUrl(rel);
}

/** Web only (used by the on-device cut-out); native builds do not store blobs this way. */
export async function saveBlobPhoto(_blob: Blob, _ext: 'png' | 'jpg' = 'png'): Promise<string> {
  throw new Error('Not supported on this platform.');
}
