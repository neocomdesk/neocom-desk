import { test } from '../../../../../e2e/support/testBase';

const OUT = 'docs/design/mockups/travel-default-origin/implemented';
const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const SIZES = { desktop: [1440, 900], mobile: [390, 844], w320: [320, 700], w1024: [1024, 768] };

for (const locale of LOCALES) {
  for (const [size, [width, height]] of Object.entries(SIZES)) {
    test.describe(() => {
      test.use({ hasTouch: size === 'mobile' || size === 'w320' });
      test(`${locale} ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript((code) => localStorage.setItem('neocom.language', code), locale);
      await page.goto('./travel/route');
      const start = page.locator('[data-stops-panel] button[aria-haspopup="dialog"]').first();
      await start.filter({ hasText: /[(（]/ }).waitFor({ timeout: 30_000 });
      await page.screenshot({ path: `${OUT}/${locale}-${size}-default.png`, fullPage: size === 'w320' });
      await start.click();
      await page.getByRole('dialog').locator('input').fill('Amarr');
      await page.getByRole('option', { name: /^Amarr/ }).click();
      await start.filter({ hasText: 'Amarr' }).waitFor();
      await page.screenshot({ path: `${OUT}/${locale}-${size}-picked.png` });
      await start.click();
      await page.getByRole('dialog').waitFor();
      await page.screenshot({ path: `${OUT}/${locale}-${size}-reset.png` });
      if (size !== 'desktop' && size !== 'mobile') return;
      await page.goto('./market?type=34');
      await page.waitForTimeout(4000);
      await page.screenshot({ path: `${OUT}/${locale}-${size}-market.png` });
    });
    });
  }
}
