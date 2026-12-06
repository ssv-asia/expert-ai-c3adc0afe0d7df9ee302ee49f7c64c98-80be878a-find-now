import { updateNode } from '@/db/nodes';

import { setCutoutBusy } from './cutout-busy';
import { composeCutout, cutoutForPhoto, localMlSupported, type CutoutWork } from './ml';
import { deletePhotoFile } from './photos';
import { getAutoCutout, getLocalAi } from './settings';

/** Make a cut-out for a freshly saved photo, in the background, if the user switched on smart features. */
export async function autoCutout(nodeId: string, photoRel: string) {
  try {
    if (!localMlSupported || !(await getLocalAi()) || !(await getAutoCutout())) return;
    setCutoutBusy(nodeId, true);
    // Quick first pass so the tile looks right straight away, then the sharp one replaces it.
    const quick = await cutoutForPhoto(photoRel, 'fast');
    if (quick) await updateNode(nodeId, { cutout_uri: quick });
    const sharp = await cutoutForPhoto(photoRel, 'best');
    if (sharp) {
      await updateNode(nodeId, { cutout_uri: sharp });
      if (quick) deletePhotoFile(quick);
    }
  } catch (e) {
    console.warn('cut-out failed', e);
  } finally {
    setCutoutBusy(nodeId, false);
  }
}

/** On demand (the Cut out button): returns true if a cut-out was made. */
export async function makeCutoutNow(nodeId: string, photoRel: string, oldCutout: string | null): Promise<boolean> {
  setCutoutBusy(nodeId, true);
  try {
    const rel = await cutoutForPhoto(photoRel, 'best');
    if (!rel) return false;
    await updateNode(nodeId, { cutout_uri: rel });
    if (oldCutout) deletePhotoFile(oldCutout);
    return true;
  } finally {
    setCutoutBusy(nodeId, false);
  }
}

export async function removeCutout(nodeId: string, cutout: string) {
  await updateNode(nodeId, { cutout_uri: null });
  deletePhotoFile(cutout);
}

/** Save a hand-corrected cut-out (the person painted over the mask) in place of the old one. */
export async function saveEditedCutout(nodeId: string, work: CutoutWork, alpha: Uint8ClampedArray, oldCutout: string | null): Promise<boolean> {
  const rel = await composeCutout({ ...work, alpha });
  if (!rel) return false;
  await updateNode(nodeId, { cutout_uri: rel });
  if (oldCutout) deletePhotoFile(oldCutout);
  return true;
}
