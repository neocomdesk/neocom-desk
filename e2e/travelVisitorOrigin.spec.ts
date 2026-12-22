import { test, expect } from './support/testBase';

const COLD_LOAD = { timeout: 15_000 };

test('a visitor sees Jita as the default start, picks a system, keeps it on reload, and resets it', async ({
  page,
}) => {
  await page.goto('./travel/route');
  const start = page.getByRole('button', { name: /^Change starting system/ });
  await expect(start).toHaveText('Jita (default)', COLD_LOAD);
  await expect(page.getByRole('heading', { name: 'Pick where the route ends' })).toBeVisible();

  await start.focus();
  await page.keyboard.press('Enter');
  const search = page.getByRole('dialog').locator('input');
  await expect(search).toBeFocused();
  await search.fill('Amarr');
  await expect(page.getByRole('option', { name: /^Amarr/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(start).toHaveText('Amarr');
  await expect(start).toBeFocused();

  await page.reload();
  await expect(start).toHaveText('Amarr', COLD_LOAD);

  await start.click();
  await page.getByRole('button', { name: 'Use the default start' }).click();
  await expect(start).toHaveText('Jita (default)');
});

test('the Market does not call the default start the visitor own system', async ({ page }) => {
  await page.goto('./market?type=34');
  await expect(page.getByText('In Jita', { exact: true })).toBeVisible(COLD_LOAD);
  await expect(page.getByText(/your system/)).toHaveCount(0);
});
