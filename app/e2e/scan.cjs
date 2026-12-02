// QR scanning in a browser with no built-in barcode detector: a fake camera "shows" a Find Now label.
// Needs ffmpeg to turn the QR image into a video for Chromium's fake camera.
const { chromium } = require('playwright');
const qrGenerator = require('qrcode-generator');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'findnow-scan-'));
(async () => {
  const qr = qrGenerator(0, 'M'); qr.addData('findnow://node/no-such-node-id'); qr.make();
  const svg = qr.createSvgTag({ cellSize: 10, margin: 4, scalable: false });
  const b0 = await chromium.launch(); const p0 = await b0.newPage({ viewport: { width: 640, height: 480 } });
  await p0.setContent(`<body style="margin:0;background:#fff;display:flex;align-items:center;justify-content:center;height:480px">${svg}</body>`);
  const png = path.join(tmp, 'qr.png'); await p0.screenshot({ path: png }); await b0.close();
  const y4m = path.join(tmp, 'qr.y4m');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', png, '-t', '4', '-r', '10', '-pix_fmt', 'yuv420p', y4m]);

  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] })).newPage();
  const errors = []; const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && new URL(r.url()).host !== 'localhost:4173') external.push(r.url()); });
  await page.goto('http://localhost:4173/');
  await page.getByText('Scan', { exact: true }).first().click();
  const found = await page.getByText('Not found').waitFor({ timeout: 60000 }).then(() => true, () => false);
  ok(found, 'a Find Now QR label shown to the camera is decoded and looked up');
  ok(external.length === 0, 'no request left localhost (decoder served from our own site) ' + external.slice(0, 2));
  ok(errors.length === 0, 'no page errors ' + errors.slice(0, 2));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
