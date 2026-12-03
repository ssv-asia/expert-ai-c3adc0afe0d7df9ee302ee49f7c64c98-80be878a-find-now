import './zxing-local';
import { BarcodeDetector } from 'barcode-detector';

import { bitmapFromBlob } from './bitmap';

/** Read a QR code out of a photo (for when live scanning is not available). Resolves with its text, or null. */
export async function scanQrFromPhoto(uri: string): Promise<string | null> {
  try {
    const bmp = await bitmapFromBlob(await (await fetch(uri)).blob());
    const found = await new BarcodeDetector({ formats: ['qr_code'] }).detect(bmp);
    bmp.close?.();
    return found[0]?.rawValue ?? null;
  } catch {
    return null;
  }
}
