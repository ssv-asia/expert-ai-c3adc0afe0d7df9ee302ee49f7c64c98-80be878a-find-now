// A photo chosen in the tap that opens the capture screen. Browsers only let a page open the camera or the photo
// library from inside a tap, so the picking happens first and the capture screen picks the result up here.
let pending: string | null = null;
export const setPendingPhoto = (uri: string | null) => { pending = uri; };
export function takePendingPhoto(): string | null {
  const p = pending;
  pending = null;
  return p;
}
