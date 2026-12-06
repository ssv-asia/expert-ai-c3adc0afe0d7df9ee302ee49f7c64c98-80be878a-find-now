import { useEffect, useState } from 'react';

import { bitmapFromBlob } from './bitmap';
import { idbDelete, idbGet, idbPut } from './idb';

const PHOTO_DIR = 'photos';
const urlCache = new Map<string, string>();

function newRel(ext = 'jpg') {
  return `${PHOTO_DIR}/${crypto.randomUUID()}.${ext}`;
}

/** Sync lookup of an already-loaded photo URL. Prefer usePhotoUri in components. */
export function photoUrl(rel: string | null | undefined): string | undefined {
  return rel ? urlCache.get(rel) : undefined;
}

async function loadUrl(rel: string): Promise<string | undefined> {
  const hit = urlCache.get(rel);
  if (hit) return hit;
  const blob = await idbGet<Blob>('photos', rel);
  if (!blob) return undefined;
  const url = URL.createObjectURL(blob);
  urlCache.set(rel, url);
  return url;
}

export function usePhotoUri(rel: string | null | undefined): string | undefined {
  // The URL lives in state (not read from the cache during render) so the React
  // Compiler cannot memoise a stale "not loaded yet" result.
  const [url, setUrl] = useState<{ rel: string; url: string } | undefined>(undefined);
  useEffect(() => {
    if (!rel) return;
    let live = true;
    loadUrl(rel).then((u) => live && u && setUrl({ rel, url: u }));
    return () => {
      live = false;
    };
  }, [rel]);
  if (!rel) return undefined;
  return url?.rel === rel ? url.url : urlCache.get(rel);
}

async function decode(sourceUri: string): Promise<ImageBitmap> {
  const blob = await (await fetch(sourceUri)).blob();
  return bitmapFromBlob(blob);
}

function drawScaled(bmp: ImageBitmap, maxEdge: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality),
  );
}

/** A stored photo should be tens of kilobytes, not megabytes: aim for under ~90 KB by lowering quality, then size. */
const TARGET_BYTES = 30_000;
async function encodeSmall(bmp: ImageBitmap, maxEdge: number): Promise<Blob> {
  let edge = maxEdge;
  let q = 0.62;
  let blob = await toBlob(drawScaled(bmp, edge), q);
  for (let i = 0; i < 16 && blob.size > TARGET_BYTES; i++) {
    if (q > 0.4) q -= 0.06;
    else if (edge > 360) edge = Math.max(360, Math.round(edge * 0.88));
    else break;
    blob = await toBlob(drawScaled(bmp, edge), q);
  }
  return blob;
}

export async function savePhoto(sourceUri: string, maxEdge = 720): Promise<string> {
  const bmp = await decode(sourceUri);
  const blob = await encodeSmall(bmp, maxEdge);
  bmp.close?.();
  const rel = newRel();
  await idbPut('photos', rel, blob);
  const url = URL.createObjectURL(blob);
  urlCache.set(rel, url);
  return rel;
}

export async function makeBase64Thumb(sourceUri: string, maxEdge = 768): Promise<string> {
  const bmp = await decode(sourceUri);
  const data = drawScaled(bmp, maxEdge).toDataURL('image/jpeg', 0.6);
  bmp.close?.();
  return data.split(',')[1];
}

export function deletePhotoFile(rel: string | null | undefined) {
  if (!rel) return;
  const url = urlCache.get(rel);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(rel);
  idbDelete('photos', rel).catch(() => {});
}

export async function readPhotoBase64(rel: string): Promise<string | null> {
  const blob = await idbGet<Blob>('photos', rel);
  if (!blob) return null;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  return dataUrl.split(',')[1] ?? null;
}

export async function writePhotoFromBase64(b64: string, ext: 'jpg' | 'png' = 'jpg'): Promise<string> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const rel = newRel(ext);
  await idbPut('photos', rel, new Blob([bytes], { type: ext === 'png' ? 'image/png' : 'image/jpeg' }));
  return rel;
}

/** Store an image blob (for example a PNG cut-out) and return its stored path. */
export async function saveBlobPhoto(blob: Blob, ext: 'png' | 'jpg' = 'png'): Promise<string> {
  const rel = newRel(ext);
  await idbPut('photos', rel, blob);
  return rel;
}
