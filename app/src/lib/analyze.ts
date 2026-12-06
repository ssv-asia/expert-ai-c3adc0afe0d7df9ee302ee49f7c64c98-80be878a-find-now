// One tap, one photo: decide whether the picture shows a room/area, a piece of storage, or a thing to store,
// name it, and spot when several separate things are in the shot. All on the device.
import type { NodeKind } from '@/db/types';
import { defaultChildKind } from '@/db/types';

import { createNode } from '@/db/nodes';
import { autoCutout } from './cutout-job';
import { saveBlobPhoto } from './photos';
import { classifyTopK, cropToBlob, findObjects, localMlSupported, type Blob2, type Guess } from './ml';
import { readText } from './ocr';
import { applyCorrection } from './corrections';
import { composeName } from './suggest';

export type Analysis = {
  kind: NodeKind;
  /** 'detected' when the picture decided it, 'default' when we fell back to what usually goes in this spot. */
  kindSource: 'detected' | 'default';
  name: string | null;
  /** What the models said before the person's earlier corrections were applied. */
  suggested: string | null;
  tags: string[];
  /** Separate things found in the picture (only when there are 2 or more). */
  objects: Blob2[];
};

const ROOM = ['library', 'home theater', 'theater', 'theatre', 'shop', 'store', 'restaurant', 'bakery', 'barbershop', 'cinema', 'greenhouse', 'patio', 'palace', 'church', 'monastery', 'dining table', 'altar'];
const FURNITURE = ['wardrobe', 'bookcase', 'chiffonier', 'desk', 'file', 'china cabinet', 'medicine chest', 'entertainment center', 'four-poster', 'crib', 'studio couch', 'rocking chair', 'folding chair', 'park bench', 'cradle', 'bassinet', 'dresser', 'sofa', 'loveseat', 'throne', 'barber chair', 'chest of drawers'];
const CONTAINER = ['carton', 'crate', 'backpack', 'mailbag', 'plastic bag', 'shopping basket', 'hamper', 'bucket', 'pail', 'barrel', 'chest', 'purse', 'pencil box', 'paper bag', 'basket', 'trunk', 'bag', 'box', 'case', 'toolbox', 'tote'];

const has = (g: Guess, words: string[]) => words.some((w) => g.label.split(',').some((part) => part.trim().includes(w)));

/** Kind from what the model thinks it sees. null = no clear signal. */
export function kindFromGuesses(guesses: Guess[]): NodeKind | null {
  for (const g of guesses) {
    if (g.p < 0.12) continue;
    if (g.group === 'room' && g.p >= 0.15) return 'room';
    if (g.group === 'container') return 'container';
    if (g.group === 'furniture') return 'furniture';
    if (g.group === 'item') return null;
    if (has(g, ROOM) && g.p >= 0.15) return 'room';
    if (has(g, CONTAINER)) return 'container';
    if (has(g, FURNITURE)) return 'furniture';
  }
  return null;
}

export async function analyzePhoto(uri: string, parentKind: NodeKind | null): Promise<Analysis> {
  const fallback = defaultChildKind(parentKind);
  if (!localMlSupported) return { kind: fallback, kindSource: 'default', name: null, suggested: null, tags: [], objects: [] };
  const [objectsR, textR] = await Promise.allSettled([findObjects(uri), readText(uri)]);
  const found = objectsR.status === 'fulfilled' ? objectsR.value : { blobs: [], coverage: 0 };
  // Name the main object by itself (cropped out of the clutter), not the whole scene.
  const main = found.blobs[0];
  const focus = main && main.area >= 0.04 && main.area < 0.7 ? main : undefined;
  const guessesR = await Promise.allSettled([classifyTopK(uri, 5, focus)]);
  const guesses = guessesR[0].status === 'fulfilled' ? guessesR[0].value : [];
  const lines = textR.status === 'fulfilled' ? textR.value : [];

  const top = guesses[0];
  const category = top && top.p >= 0.2 && top.name ? top.name : null;
  const composed = composeName(category, lines);

  let kind: NodeKind | null = kindFromGuesses(guesses);
  const total = found.blobs.reduce((n, b) => n + b.area, 0) || 1;
  const spread = found.blobs.length >= 2 && found.blobs[0].area / total < 0.6;
  if (!kind) {
    if (found.coverage > 0.8 && (top?.p ?? 0) < 0.25) kind = 'room'; // wide shot, nothing dominant
    else if (parentKind === 'container') kind = 'item';
    else if (found.blobs.length) kind = 'item';
  }
  // Something inside a box is an item unless the picture clearly says otherwise.
  if (parentKind === 'container' && kind !== 'container') kind = 'item';
  return {
    kind: kind ?? fallback,
    kindSource: kind ? 'detected' : 'default',
    name: composed?.name ? applyCorrection(composed.name) : null,
    suggested: composed?.name ?? null,
    tags: composed?.tags ?? [],
    objects: spread || (found.blobs.length >= 2 && kind === 'item') ? found.blobs.filter((b) => b.area / total >= 0.12) : [],
  };
}

/** Make one item per separate thing in the photo: its own crop, name and (in the background) cut-out. */
export async function splitIntoItems(uri: string, boxes: Blob2[], parentId: string | null, onProgress?: (done: number, total: number) => void): Promise<number> {
  let made = 0;
  for (const box of boxes) {
    const blob = await cropToBlob(uri, box);
    const objectUrl = URL.createObjectURL(blob);
    let name = 'Item';
    let tags: string[] = [];
    try {
      const a = await analyzePhoto(objectUrl, 'container');
      if (a.name) name = a.name;
      tags = a.tags;
    } catch {
      // keep the default name
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    const rel = await saveBlobPhoto(blob, 'jpg');
    const node = await createNode({ parent_id: parentId, kind: 'item', name, photo_uri: rel, tags });
    autoCutout(node.id, rel);
    made++;
    onProgress?.(made, boxes.length);
  }
  return made;
}
