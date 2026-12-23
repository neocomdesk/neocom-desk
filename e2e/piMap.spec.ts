import { test, expect } from './support/testBase';
import { openTanoo } from './support/piTanoo';
import { expectNoPageOverflow } from './support/overflow';

const VIEWPORTS = [
  ['phone', { width: 390, height: 844 }],
  ['desktop', { width: 1440, height: 900 }],
] as const;
const COOLANT = 9832;

for (const [label, viewport] of VIEWPORTS) {
  test.describe(`PI Map (${label})`, () => {
    test.use({ viewport });

    test('walks from a product to its input and on to Plan', async ({ page }) => {
      await openTanoo(page, `./planetary-industry/map?product=${COOLANT}`);
      const heading = page.getByRole('heading', { name: /^Coolant/ });
      await expect(heading).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByText('You make this on Tanoo I, with Electrolytes from Tanoo V.')
      ).toBeVisible();
      await expectNoPageOverflow(page);

      const detail = page.locator('section', { has: heading }).last();
      await detail.getByRole('button', { name: /^Electrolytes/ }).click();
      await expect(page).toHaveURL(/[?&]product=2390\b/);
      await expect(page.getByRole('heading', { name: /^Electrolytes/ })).toBeVisible();

      await page.goto(`./planetary-industry/map?product=${COOLANT}`);
      await page.getByRole('link', { name: 'Plan this product' }).click();
      await expect(page).toHaveURL(new RegExp(`/planetary-industry/plan.*${COOLANT}`));
    });

    test('the whole map scrolls inside its panel, and a product opens', async ({ page }) => {
      await openTanoo(page, `./planetary-industry/map?product=${COOLANT}`);
      await page.getByRole('button', { name: 'Whole map' }).click({ timeout: 20_000 });
      const every = page.locator('section', {
        has: page.getByRole('heading', { name: 'Every product' }),
      });
      await expect(every.first()).toBeVisible();
      await expectNoPageOverflow(page);
      const scrolls = await every
        .first()
        .locator('.overflow-x-auto')
        .first()
        .evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(scrolls).toBe(label === 'phone');

      await every
        .first()
        .getByRole('button', { name: /^Water You make this/ })
        .click();
      await expect(page.getByRole('heading', { name: /^Water\b/ })).toBeVisible();
      await expect(page).toHaveURL(/[?&]product=3645\b/);
      await expectNoPageOverflow(page);
    });
  });
}
