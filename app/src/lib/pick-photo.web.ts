/**
 * Open the phone's own camera app, or the photo library, and resolve with the picture (null if cancelled).
 * This must be called straight from a tap handler, before any await: iOS Safari silently ignores it otherwise.
 * It uses a plain file input, which works in every iPhone and Android browser without camera permissions or video.
 */
export function pickPhoto(opts: { camera: boolean }): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (opts.camera) input.setAttribute('capture', 'environment');
    input.setAttribute('aria-label', opts.camera ? 'Take a photo' : 'Choose a photo');
    input.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;';
    let done = false;
    const finish = (uri: string | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(uri);
    };
    input.addEventListener('change', () => {
      const f = input.files?.[0];
      finish(f ? URL.createObjectURL(f) : null);
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}
