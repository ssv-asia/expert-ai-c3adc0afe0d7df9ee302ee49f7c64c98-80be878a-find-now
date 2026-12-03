import * as ImagePicker from 'expo-image-picker';

import { dialog } from '@/lib/dialog';

/** Take a photo or choose one; resolves with its uri, or null if cancelled. */
export async function pickPhoto(opts: { camera: boolean }): Promise<string | null> {
  if (opts.camera) {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) {
      dialog('Camera access is off', 'Enable it in Settings to take a photo.');
      return null;
    }
  }
  const res = opts.camera
    ? await ImagePicker.launchCameraAsync({ quality: 0.9 })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  return res.canceled || !res.assets?.[0] ? null : res.assets[0].uri;
}
