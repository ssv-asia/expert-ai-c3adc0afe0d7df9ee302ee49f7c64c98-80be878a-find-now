// iPhone behaviour, as close as Chromium can get: iPhone identity, no live-camera API, Safari's missing permission query.
//   node e2e/serve.mjs dist 4173 &   node e2e/ios.cjs
const { chromium, devices } = require('playwright');
const { openFold } = require('./fold.cjs');
const fs = require('fs');
const url = 'http://localhost:4173/';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const IMG = process.env.IOS_TEST_IMAGE || require('path').join(__dirname, 'fixtures', 'dog.jpg');
const phone = devices['iPhone 13'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ ...phone, userAgent: phone.userAgent, defaultBrowserType: undefined });
  await ctx.addInitScript(() => {
    // Safari: Permissions API throws for 'camera'; and count any attempt at live video.
    window.__gum = 0;
    try { Object.defineProperty(navigator, 'permissions', { value: { query: () => Promise.reject(new TypeError('Safari: camera is not a valid permission name')) } }); } catch (e) { /* ignore */ }
    const md = navigator.mediaDevices;
    if (md) { const orig = md.getUserMedia?.bind(md); md.getUserMedia = (...a) => { window.__gum++; return orig ? orig(...a) : Promise.reject(new Error('no camera')); }; }
    // iOS < 15.4 has no randomUUID: the page must cope.
    try { delete Crypto.prototype.randomUUID; } catch (e) { /* ignore */ }
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });

  await page.goto(url);
  await page.getByText('Take a photo to begin').waitFor({ timeout: 30000 });
  ok(await page.evaluate(() => typeof crypto.randomUUID === 'function'), 'randomUUID is available even when the browser lacks it');

  // Take a photo: the tap itself opens the camera app (file input with capture)
  await page.getByText('Add first photo').click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.getByText('Take Photo', { exact: true }).click()]);
  const capture = await chooser.element().getAttribute('capture');
  ok(capture === 'environment', 'Take Photo opens the camera app (input capture=environment)');
  await chooser.setFiles(IMG);
  await page.getByText('Save', { exact: true }).first().waitFor({ timeout: 20000 });
  ok(true, 'the photo arrives in the capture screen with a Save button');
  ok((await page.evaluate(() => window.__gum)) === 0, 'no live video was requested on iPhone');
  await page.getByText('Save', { exact: true }).first().click();
  await page.getByText(/1 entr/).first().waitFor({ timeout: 20000 });
  ok(true, 'saved: the new entry shows on the home screen');

  // Choose from library
  await page.getByLabel('Add').or(page.getByRole('button', { name: /add/i })).first().click().catch(() => {});
  if (!(await page.getByText('Choose from Library', { exact: true }).count())) await page.locator('[aria-label="Add"]').first().click().catch(() => {});
  const [lib] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.getByText('Choose from Library', { exact: true }).click()]);
  ok((await lib.element().getAttribute('capture')) === null, 'Choose from Library opens the photo library (no capture attribute)');
  await lib.setFiles(IMG);
  await page.getByText('Save', { exact: true }).first().waitFor({ timeout: 20000 });
  ok(true, 'library photo reaches the capture screen');
  await page.getByText('Save & Add Another', { exact: true }).click();
  await page.getByText('Take a photo', { exact: true }).waitFor({ timeout: 20000 });
  ok(true, 'after Save & Add Another the screen offers the camera shutter again');
  const [again] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.getByLabel('Take photo').click()]);
  await again.setFiles(IMG);
  await page.getByText('Save', { exact: true }).first().waitFor({ timeout: 20000 });
  ok(true, 'the shutter on the capture screen opens the camera app too');
  const nodes = await page.evaluate(() => window.__seed.nodes().then((n) => n.length));
  ok(nodes >= 2, `two entries saved (${nodes})`);

  await page.getByText('Save', { exact: true }).first().click();
  await page.getByRole('tab', { name: /Settings/ }).waitFor({ timeout: 20000 });
  // Settings: install help for iPhone
  await page.getByRole('tab', { name: /Settings/ }).click();
  await openFold(page, 'Install'); // sections fold away
  await page.getByText('Add Boxy to your Home Screen', { exact: true }).waitFor({ timeout: 10000 });
  ok(true, 'Settings explains Add to Home Screen on iPhone');

  console.log('console errors:', errors.length);
  errors.slice(0, 5).forEach((e) => console.log('  ', e.slice(0, 200)));
  if (errors.length) process.exitCode = 1;

  // Desktop/Android-like browser where the camera permission check hangs or fails: never a blank screen.
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx2.addInitScript(() => {
    try { Object.defineProperty(navigator, 'permissions', { value: { query: () => new Promise(() => {}) } }); } catch (e) { /* ignore */ }
    try { Object.defineProperty(navigator, 'mediaDevices', { value: undefined }); } catch (e) { /* ignore */ }
  });
  const p2 = await ctx2.newPage();
  await p2.goto(url + 'capture?mode=camera');
  ok(await p2.getByText('Use the camera app instead').waitFor({ timeout: 8000 }).then(() => true).catch(() => false), 'a stalled permission check falls back to buttons, not a blank screen');
  await browser.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
