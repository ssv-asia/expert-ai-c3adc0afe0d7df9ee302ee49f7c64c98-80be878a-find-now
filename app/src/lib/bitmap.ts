/**
 * Decode an image the way the browser would display it, with the camera's rotation applied. iPhone photos are stored
 * sideways with an orientation flag; createImageBitmap(blob) ignores the flag in some Safari versions, an <img> never does.
 */
export async function bitmapFromBlob(blob: Blob): Promise<ImageBitmap> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return await createImageBitmap(img);
  } catch {
    return createImageBitmap(blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}
