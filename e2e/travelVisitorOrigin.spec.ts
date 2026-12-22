import { test, expect } from './support/testBase';

const COLD_LOAD = { timeout: 15_000 };

test('a visitor sees Jita as the default start, picks a system, keeps it on reload, and resets it', async ({
  page,
}) => {
  await page.goto('./travel/route');
  const start = page.getByRole('button', { name: /^Change starting system/ });
  await expect(start).toHaveText('Jita (default)', COLD_LOAD);
  await expect(page.getByRole('heading', { name: 'Pick where the route ends' })).toBeVisible();

  await start.click();
  await page.getByRole('dialog').locator('input').fill('Amarr');
  await page.getByRole('option', { name: /^Amarr/ }).click();
  await expect(start).toHaveText('Amarr');

  await page.reload();
  await expect(start).toHaveText('Amarr', COLD_LOAD);

  await start.click();
  await page.getByRole('button', { name: 'Use the default start' }).click();
  await expect(start).toHaveText('Jita (default)');
});
