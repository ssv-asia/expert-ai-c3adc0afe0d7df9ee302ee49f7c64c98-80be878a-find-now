import { ActionSheetIOS, Platform } from 'react-native';
import { router } from 'expo-router';

import type { NodeKind } from '@/db/types';
import { tr } from '@/lib/i18n';
import { dialog } from '@/lib/dialog';
import { pickPhoto } from '@/lib/pick-photo';
import { setPendingPhoto } from '@/lib/pending-photo';
import { isIOSWeb } from '@/lib/device';

/** Opens the "add something here" choices: photo, library, or manual entry. */
export function showAddMenu(parentId: string | null, parentKind: NodeKind | null) {
  const p = { parentId: parentId ?? '', parentKind: parentKind ?? '' };
  const go = (choice: 'camera' | 'library' | 'manual') => {
    if (choice === 'manual') return router.push({ pathname: '/edit', params: p });
    if (Platform.OS === 'web' && (isIOSWeb || choice === 'library')) {
      // Browsers (iOS Safari above all) only open the camera or photo library from inside the tap itself, so pick
      // the photo right here and hand it to the capture screen, instead of asking from the screen that opens next.
      pickPhoto({ camera: choice === 'camera' }).then((uri) => {
        if (!uri) return;
        setPendingPhoto(uri);
        router.push({ pathname: '/capture', params: { ...p, mode: choice } });
      });
      return;
    }
    router.push({ pathname: '/capture', params: { ...p, mode: choice } });
  };
  const labels = [tr('add.photo'), tr('add.library'), tr('add.manual')];
  const choices = ['camera', 'library', 'manual'] as const;
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...labels, tr('common.cancel')], cancelButtonIndex: labels.length },
      (i) => {
        if (i < labels.length) go(choices[i]);
      },
    );
  } else {
    dialog(tr('add.title'), undefined, [
      ...labels.map((text, i) => ({ text, onPress: () => go(choices[i]) })),
      { text: tr('common.cancel'), style: 'cancel' as const },
    ]);
  }
}
