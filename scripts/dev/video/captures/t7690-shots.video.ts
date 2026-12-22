import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { shootAllLanguages } from '../kit/languageShots';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7690-shots';
mkdirSync(OUT, { recursive: true });

const LINES = 'Tritanium 125000\nDamage Control II 3\nNotARealItem 10';
const LONG = [
  ...Array.from({ length: 39 }, () => 'Tritanium\t100\tMineral\tMaterial\t\t1.00 m3\t500.00 ISK'),
  'NotARealItem 10',
  'Pyerite 5',
].join('\n');

async function appraise(page: Page, text: string) {
  const box = page.locator('#market-appraisal-text');
  const folded = page.getByRole('button', { name: /Edit list/ });
  await box.or(folded).first().waitFor({ timeout: 90_000 });
  if (!(await box.isVisible())) await folded.click();
  await box.fill(text);
  await page.getByRole('button', { name: 'Appraise', exact: true }).click();
  await page.getByRole('button', { name: 'Review', exact: true }).waitFor();
  await page.waitForTimeout(3000);
}

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 700 },
  { width: 1024, height: 800 },
];

for (const size of SIZES) {
  test.describe(`${size.width}`, () => {
    test.use({ viewport: size, hasTouch: size.width < 800 });
    test(`partial ${size.width}`, async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, './market/appraisal?hub=jita');
      await appraise(page, LINES);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shootAllLanguages(page, `${OUT}/partial-${size.width}`);
      if (size.width !== 1440 && size.width !== 390) return;
      const review = page.getByRole('button', { name: 'Review', exact: true });
      await review.click();
      await shootAllLanguages(page, `${OUT}/review-${size.width}`);
      await page.locator('#market-appraisal-text').fill(`${LINES}\nPyerite 1`);
      await review.click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await shootAllLanguages(page, `${OUT}/draft-${size.width}`);
      await appraise(page, LONG);
      await page.getByRole('button', { name: 'Review', exact: true }).click();
      await page.screenshot({ path: `${OUT}/long-${size.width}-en.png`, scale: 'css' });
    });
  });
}
