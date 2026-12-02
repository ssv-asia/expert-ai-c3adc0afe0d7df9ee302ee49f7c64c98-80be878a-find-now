import { updateNode } from '@/db/nodes';

import { cutoutForPhoto, localMlSupported } from './ml';
import { deletePhotoFile } from './photos';
import { getLocalAi } from './settings';

/** Make a cut-out for a freshly saved photo, in the background, if the user switched on smart features. */
export async function autoCutout(nodeId: string, photoRel: string) {
  try {
    if (!localMlSupported || !(await getLocalAi())) return;
    const rel = await cutoutForPhoto(photoRel);
    if (rel) await updateNode(nodeId, { cutout_uri: rel });
  } catch (e) {
    console.warn('cut-out failed', e);
  }
}

/** On demand (the Cut out button): returns true if a cut-out was made. */
export async function makeCutoutNow(nodeId: string, photoRel: string, oldCutout: string | null): Promise<boolean> {
  const rel = await cutoutForPhoto(photoRel);
  if (!rel) return false;
  await updateNode(nodeId, { cutout_uri: rel });
  if (oldCutout) deletePhotoFile(oldCutout);
  return true;
}

export async function removeCutout(nodeId: string, cutout: string) {
  await updateNode(nodeId, { cutout_uri: null });
  deletePhotoFile(cutout);
}
