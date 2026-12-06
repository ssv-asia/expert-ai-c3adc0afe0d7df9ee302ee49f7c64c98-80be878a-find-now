// Native builds: on-device models are not wired up yet (iOS will use Apple Vision later), so these do nothing.
// The web build has the real implementation in ml.web.ts.

export const localMlSupported = false;

export async function classifyLocal(_url: string): Promise<{ name: string; confidence: number } | null> {
  return null;
}

/** Returns the stored path of a new cut-out image made from the stored photo, or null. */
export async function cutoutForPhoto(_photoRel: string, _quality: 'fast' | 'best' = 'best'): Promise<string | null> {
  return null;
}

export type Guess = { name: string; label: string; p: number; group?: 'room' | 'furniture' | 'container' | 'item' };
export type Blob2 = { x: number; y: number; w: number; h: number; area: number };
export async function classifyTopK(_url: string, _k = 5, _focus?: { x: number; y: number; w: number; h: number }): Promise<Guess[]> {
  return [];
}
export async function findObjects(_url: string): Promise<{ blobs: Blob2[]; coverage: number }> {
  return { blobs: [], coverage: 0 };
}
/** A cropped region of the picture. */
export async function cropToBlob(_url: string, _box: { x: number; y: number; w: number; h: number }): Promise<Blob> {
  throw new Error('Not available on this device yet.');
}

export function warmUpMl() {}

export type CutoutWork = { photo: unknown; alpha: Uint8ClampedArray; W: number; H: number };
export async function detectCutout(_photoRel: string, _quality: 'fast' | 'best' = 'best'): Promise<CutoutWork | null> {
  return null;
}
export async function composeCutout(_work: CutoutWork): Promise<string | null> {
  return null;
}
export async function loadCutoutWork(_photoRel: string, _cutoutRel: string): Promise<CutoutWork | null> {
  return null;
}
