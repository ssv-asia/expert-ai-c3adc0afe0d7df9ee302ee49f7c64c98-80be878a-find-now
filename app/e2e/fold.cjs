// Settings and long pages fold their sections: open one (only if it is closed) by its title.
exports.openFold = async function openFold(page, name) {
  const b = page.getByRole('button', { name, exact: true }).first();
  await b.waitFor({ timeout: 8000 });
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
  await page.waitForTimeout(150);
};
