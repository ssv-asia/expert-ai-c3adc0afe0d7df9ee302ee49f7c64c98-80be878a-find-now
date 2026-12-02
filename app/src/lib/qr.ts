import qrGenerator from 'qrcode-generator';

const PREFIX = 'findnow://node/';

export function nodeQrPayload(id: string): string {
  return `${PREFIX}${id}`;
}

export function parseNodeQr(data: string): string | null {
  const t = data.trim();
  return t.startsWith(PREFIX) ? t.slice(PREFIX.length) || null : null;
}

/** QR as an SVG string (works for on-screen SvgXml and for print HTML). */
export function qrSvg(text: string, cellSize = 6, margin = 2): string {
  const qr = qrGenerator(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize, margin, scalable: true });
}
