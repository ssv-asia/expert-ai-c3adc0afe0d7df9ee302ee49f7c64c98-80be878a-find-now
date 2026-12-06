// Keep, touch up or remove a cut-out.
const { chromium } = require('playwright');
const path = require('path');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const IMG = process.env.ML_TEST_IMAGE || path.join(__dirname, 'fixtures', 'dog.jpg');
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await page.getByText('Add first photo').click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Choose from Library').last().click()]);
  await fc.setFiles(IMG);
  await page.getByText('Save', { exact: true }).first().waitFor({ timeout: 30000 });
  await page.getByText('Save', { exact: true }).first().click();
  await page.getByText(/1 entr/).first().waitFor({ timeout: 20000 });
  // open the item once a cut-out exists
  await page.getByLabel(/Samoyed|Dog|Untitled/i).first().click();
  const refine = page.getByText('Refine', { exact: true });
  await refine.waitFor({ timeout: 60000 });
  ok(true, 'item offers Refine once the cut-out is ready');
  ok(await page.getByText('Original', { exact: true }).count() > 0, 'and Original (remove the cut-out)');
  const alphaShare = () => page.evaluate(async () => {
    const nodes = await window.__seed.nodes();
    const n = nodes[0];
    const blob = await window.__ml.idbGet('photos', n.cutout_uri);
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let on = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 128) on++;
    return on / (c.width * c.height);
  });
  const before = await alphaShare();
  await refine.click();
  const canvas = page.getByLabel('Cut-out preview');
  await canvas.waitFor({ timeout: 60000 });
  ok(true, 'the editor opens with the preview');
  const box = await canvas.boundingBox();
  await page.getByText('Large', { exact: true }).click();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.35);
  await page.mouse.down();
  // zig-zag through the middle so the stroke reliably crosses the object whatever the model returned
  for (let r = 0; r < 5; r++) for (let i = 0; i <= 12; i++) await page.mouse.move(box.x + box.width * (r % 2 ? 0.8 - 0.05 * i : 0.2 + 0.05 * i), box.y + box.height * (0.3 + 0.1 * r));
  await page.mouse.up();
  await page.getByText('Done', { exact: true }).click();
  await page.getByText('Refine', { exact: true }).waitFor({ timeout: 30000 });
  const after = await alphaShare();
  ok(after < before - 0.01, `erasing removed part of the object (${(before * 100).toFixed(0)}% -> ${(after * 100).toFixed(0)}% kept)`);
  // restore everything we erased: undo
  await page.getByText('Refine', { exact: true }).click();
  await canvas.waitFor({ timeout: 60000 });
  ok(true, 'it reopens for more touching up');
  await page.getByText('Use original photo', { exact: true }).click();
  await page.getByText('Cut out', { exact: true }).waitFor({ timeout: 20000 });
  ok(true, 'Use original photo removes the cut-out (and offers Cut out again)');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
