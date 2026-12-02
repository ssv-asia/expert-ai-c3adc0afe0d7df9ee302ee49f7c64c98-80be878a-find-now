import { ActionSheetIOS, Platform } from 'react-native';
import { router } from 'expo-router';

import type { NodeKind } from '@/db/types';
import { dialog } from '@/lib/dialog';

/** Opens the "add something here" choices: photo, library, or manual entry. */
export function showAddMenu(parentId: string | null, parentKind: NodeKind | null) {
  const p = { parentId: parentId ?? '', parentKind: parentKind ?? '' };
  const go = (choice: 'camera' | 'library' | 'manual') => {
    if (choice === 'manual') router.push({ pathname: '/edit', params: p });
    else router.push({ pathname: '/capture', params: { ...p, mode: choice } });
  };
  const labels = ['Take Photo', 'Choose from Library', 'Add Without Photo'];
  const choices = ['camera', 'library', 'manual'] as const;
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...labels, 'Cancel'], cancelButtonIndex: labels.length },
      (i) => {
        if (i < labels.length) go(choices[i]);
      },
    );
  } else {
    dialog('Add', undefined, [
      ...labels.map((text, i) => ({ text, onPress: () => go(choices[i]) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }
}
