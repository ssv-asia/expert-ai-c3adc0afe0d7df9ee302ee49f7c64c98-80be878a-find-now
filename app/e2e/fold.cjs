// Settings and long pages fold their sections: open one (only if it is closed) by its title.
exports.openFold = async function openFold(page, name) {
  const b = page.getByRole('button', { name, exact: true }).first();
  await b.waitFor({ timeout: 8000 });
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
  await page.waitForTimeout(150);
};

// The home list is narrowed from the Search Filters sheet (no chip row any more).
exports.setType = async function setType(page, label) { // 'Areas' | 'Storage' | 'Items' | 'All'
  await page.getByLabel('Filters', { exact: true }).click();
  await page.getByText('Type filter').click();
  await page.getByText(new RegExp('^' + label + ' \\(\\d+\\)')).click();
  await page.waitForTimeout(500);
};
exports.setStatus = async function setStatus(page, label) { // 'Lent out' | 'Expiring or expired'
  await page.getByLabel('Filters', { exact: true }).click();
  await page.getByText('Status filter').click();
  await page.getByText(label, { exact: true }).last().click();
  await page.waitForTimeout(500);
};
