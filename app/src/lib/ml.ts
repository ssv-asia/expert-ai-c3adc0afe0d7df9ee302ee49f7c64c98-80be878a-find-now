// Native builds: on-device models are not wired up yet (iOS will use Apple Vision later), so these do nothing.
// The web build has the real implementation in ml.web.ts.

export const localMlSupported = false;

export async function classifyLocal(_url: string): Promise<{ name: string; confidence: number } | null> {
  return null;
}

/** Returns the stored path of a new cut-out image made from the stored photo, or null. */
export async function cutoutForPhoto(_photoRel: string): Promise<string | null> {
  return null;
}
