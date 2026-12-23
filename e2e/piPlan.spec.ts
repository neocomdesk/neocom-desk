import type { Page } from '@playwright/test';
import { test, expect } from './support/testBase';
import { openTanoo } from './support/piTanoo';
import { expectNoPageOverflow } from './support/overflow';

const VIEWPORTS = [
  ['phone', { width: 390, height: 844 }],
  ['desktop', { width: 1440, height: 900 }],
] as const;
const PLAN = './planetary-industry/plan';
const GOALS = 'q=product&goals=9832:240,9848:30';

const question = (page: Page, name: string) =>
  page
    .getByRole('group', { name: 'What do you want to do?' })
    .getByRole('button', { name, exact: true });

async function allowHauling(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Planetary Industry settings/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: /haul between my planets/i }).check();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
}

for (const [label, viewport] of VIEWPORTS) {
  test.describe(`PI Plan (${label})`, () => {
    test.use({ viewport });

    test('the question lives in the URL, and Back leaves Plan', async ({ page }) => {
      await openTanoo(page, './planetary-industry/colonies');
      await page.getByRole('main').getByRole('tab', { name: 'Plan' }).click();
      await expect(question(page, 'Improve my planets')).toHaveAttribute('aria-pressed', 'true', {
        timeout: 20_000,
      });
      await question(page, 'Best to build').click();
      await expect(page).toHaveURL(/\?q=find-best$/);
      await page.reload();
      await expect(question(page, 'Best to build')).toHaveAttribute('aria-pressed', 'true', {
        timeout: 20_000,
      });
      await question(page, 'Make a product').click();
      await expect(page).toHaveURL(/\?q=product$/);
      await page.goBack();
      await expect(page).toHaveURL(/planetary-industry\/colonies/);
    });

    test('Improve: a planet opens to its steps, and a tick is kept', async ({ page }) => {
      await openTanoo(page, `${PLAN}?q=make-more`);
      const row = page.getByRole('button', { name: /^Tanoo VI\b/ });
      await row.click({ timeout: 20_000 });
      const step = page.getByRole('tabpanel').getByRole('checkbox').first();
      await step.check();
      await expectNoPageOverflow(page);
      await page.reload();
      await row.click({ timeout: 20_000 });
      await expect(step).toBeChecked();
    });

    test('Improve: the best use of all planets follows the hauling choice', async ({ page }) => {
      await openTanoo(page, `${PLAN}?q=make-more`);
      await expect(page.getByRole('button', { name: /^Tanoo VI\b/ })).toBeVisible({
        timeout: 20_000,
      });
      await allowHauling(page);
      await page
        .getByRole('button', { name: /^Best use of all your planets/ })
        .click({ timeout: 20_000 });
      await expect(page.getByText(/It takes hauling between planets\./)).toBeVisible();
      await expectNoPageOverflow(page);
    });

    test('Best to build: how-to and add-a-planet panels open and close', async ({ page }) => {
      await openTanoo(page, `${PLAN}?q=find-best`);
      await expect(page.getByRole('heading', { name: 'Best for your planet types' })).toBeVisible({
        timeout: 20_000,
      });
      await page
        .getByRole('button', { name: /^Viral Agent/ })
        .first()
        .click();
      await page.getByRole('button', { name: 'Show me how' }).click();
      const how = page.getByRole('dialog', { name: 'How to make Viral Agent' });
      await expect(how.getByRole('heading', { name: /Build this/ })).toBeVisible();
      await expectNoPageOverflow(page);
      await page.keyboard.press('Escape');
      await expect(how).toHaveCount(0);

      await page.getByRole('button', { name: /^Lava/ }).click();
      const add = page.getByRole('dialog', { name: 'Add a Lava planet' });
      await expect(add.getByText(/products it unlocks/)).toBeVisible();
      await expect(add.getByText(/All 6 of your planet slots are used/)).toBeVisible();
      await expectNoPageOverflow(page);
    });

    test('Make a product: says what is in the way, with its tables', async ({ page }) => {
      await openTanoo(page, `${PLAN}?${GOALS}`);
      await expect(page.getByText('0 of 240 a day')).toBeVisible({ timeout: 20_000 });
      const factory = page.getByRole('checkbox', { name: /Add a second Coolant factory/ });
      await factory.check();
      await page.getByRole('button', { name: /^Hauling for Coolant/ }).click();
      await page.getByRole('button', { name: /^Everything Coolant needs/ }).click();
      await expect(page.getByRole('table', { name: 'Everything Coolant needs' })).toBeVisible();
      await expectNoPageOverflow(page);

      await page.goto('./planetary-industry/map?product=9832&goals=9832:240');
      await expect(
        page.getByRole('checkbox', { name: /second Coolant factory on Tanoo I/ })
      ).toBeChecked({ timeout: 20_000 });
    });
  });
}
