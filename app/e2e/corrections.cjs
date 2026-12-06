// A corrected name is remembered: next time the same suggestion is replaced by the person's wording.
const { chromium } = require('playwright');
const path = require('path');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const IMG = process.env.ML_TEST_IMAGE || path.join(__dirname, 'fixtures', 'dog.jpg');
const nameBox = (page) => page.locator('input[placeholder="Name"], input[placeholder="Thinking…"]').first();
async function addPhoto(page, first) {
  if (first) await page.getByText('Add first photo').click();
  else await page.getByLabel('Add', { exact: true }).last().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Choose from Library').last().click()]);
  await fc.setFiles(IMG);
  await page.getByText('Save', { exact: true }).first().waitFor({ timeout: 30000 });
}
async function suggested(page) {
  for (let i = 0; i < 100; i++) { const v = await nameBox(page).inputValue(); if (v) return v; await page.waitForTimeout(300); }
  return '';
}
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await addPhoto(page, true);
  const first = await suggested(page);
  ok(first === 'Samoyed', `first suggestion is "${first}"`);
  await nameBox(page).fill('Fluffy dog');
  await page.getByText('Save', { exact: true }).first().click();
  await page.getByText(/1 entr/).first().waitFor({ timeout: 20000 });
  await addPhoto(page, false);
  const second = await suggested(page);
  ok(second === 'Fluffy dog', `second time it uses the corrected name: "${second}"`);
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 5).join('\n')); process.exit(1); });
