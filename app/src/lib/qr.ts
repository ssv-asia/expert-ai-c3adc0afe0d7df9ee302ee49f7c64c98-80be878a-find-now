import qrGenerator from 'qrcode-generator';

// Labels hold a normal web link, so the phone's own camera opens Boxy straight to the box (and installed apps catch it).
// Older labels (findnow://node/<id>) still scan inside the app.
const ORIGIN = 'https://find.ssv.asia';
const LEGACY = 'findnow://node/';

export function nodeQrPayload(id: string): string {
  return `${ORIGIN}/n/${id}`;
}

export function parseNodeQr(data: string): string | null {
  const t = data.trim();
  if (t.startsWith(LEGACY)) return t.slice(LEGACY.length) || null;
  const m = /^https?:\/\/[^/\s]+\/n\/([A-Za-z0-9_-]{8,64})\/?(?:[?#].*)?$/.exec(t);
  return m ? m[1] : null;
}

/** QR as an SVG string (works for on-screen SvgXml and for print HTML). */
export function qrSvg(text: string, cellSize = 6, margin = 2): string {
  const qr = qrGenerator(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize, margin, scalable: true });
}
