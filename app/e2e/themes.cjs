// Themes follow the phone by default, can be changed, and Settings sections fold and remember it.
const { chromium } = require('playwright');
const { openFold } = require('./fold.cjs');
const url = process.env.APP_URL || 'http://localhost:4173';
let failed = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
(async () => {
  const browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url + '/settings');
    await page.getByText('Looks', { exact: true }).waitFor({ timeout: 30000 });
    const lt = await page.evaluate(() => document.documentElement.classList.contains('lt'));
    ok(lt === (scheme === 'light'), `a ${scheme} phone gets the ${scheme} look by default`);
    const looks = page.getByRole('button', { name: 'Looks', exact: true });
    ok((await looks.getAttribute('aria-expanded')) === 'false', 'Looks starts folded');
    if (scheme === 'dark') {
      await openFold(page, 'Looks');
      ok((await looks.getAttribute('aria-expanded')) === 'true', 'tapping the header unfolds it');
      await page.getByLabel('Plum').click();
      await page.getByLabel('Light', { exact: true }).click();
      const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('boxy.prefs') || '{}'));
      ok(prefs.theme === 'plum' && prefs.appearance === 'light', 'colour theme and light/dark choice are saved');
      await page.reload();
      await page.getByText('Looks', { exact: true }).waitFor({ timeout: 30000 });
      ok((await page.getByRole('button', { name: 'Looks', exact: true }).getAttribute('aria-expanded')) === 'true', 'the section stays unfolded after a reload');
      ok(await page.evaluate(() => document.documentElement.classList.contains('lt')), 'the saved Light choice wins over the phone');
      await page.getByRole('button', { name: 'Looks', exact: true }).click();
      ok((await page.getByRole('button', { name: 'Looks', exact: true }).getAttribute('aria-expanded')) === 'false', 'it folds again');
    }
    ok(errors.length === 0, 'no page errors ' + errors.join('|'));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pa-IN' });
    const page = await ctx.newPage();
    await page.goto(url + '/settings');
    await page.getByText('ਦਿੱਖ', { exact: true }).first().waitFor({ timeout: 30000 }).then(() => ok(true, 'Punjabi phone: the new Settings sections are in Punjabi'), () => ok(false, 'Punjabi phone: the new Settings sections are in Punjabi'));
    await ctx.close();
  }
  await browser.close();
  if (failed) { console.log(failed + ' failed'); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
