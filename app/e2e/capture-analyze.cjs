// One-tap capture: a photo with several separate things offers to split into items.
//   MULTI_IMAGE=/path/to/photo.jpg node e2e/capture-analyze.cjs   (needs dist served on :4173)
const { chromium } = require('playwright');
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
  await page.goto('http://localhost:4173/');
  await page.getByText('Take a photo to begin').waitFor({ timeout: 60000 });
  await page.getByLabel('Add', { exact: true }).last().click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Choose from Library').last().click()]);
  await fc.setFiles(process.env.MULTI_IMAGE);
  const banner = page.getByText(/separate things spotted/);
  await banner.waitFor({ timeout: 90000 });
  const text = await banner.innerText();
  const n = Number(/(\d+) separate/.exec(text)[1]);
  ok(n >= 2, 'several things in one photo are spotted: ' + text);
  await page.getByText(/^Split into/).click();
  await page.getByText(`Items ${n}`).waitFor({ timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const body = await page.locator('body').innerText();
  console.log('   after split:', body.replace(/\n+/g, ' | ').slice(0, 220));
  ok(new RegExp(`Items\\s*${n}`).test(body), `${n} items were created`);
  ok(errors.length === 0, 'no console errors ' + errors.slice(0, 2).join(' / '));
  await b.close();
})().catch((e) => { console.error('E2E FAILED:', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
