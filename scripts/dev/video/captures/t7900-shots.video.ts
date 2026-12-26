import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB18 } from '../scenes/b18-stock/world';

test.setTimeout(180_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7900-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

test('Stock table Multibuy copy at both widths', async ({ page }) => {
  await hideSandboxNoise(page);
  await page.setViewportSize(SIZES.desktop);
  await openB18(page, './market/stock');
  const copy = page.getByRole('button', { name: 'Copy Multibuy' });
  const tick = (name: string) => page.getByRole('checkbox', { name: `Select ${name}` });
  for (const [width, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    const selectAll = page.getByRole('button', { name: 'Select all' });
    const shot = async (state: string) => {
      await selectAll.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/${state}-${width}.png`, scale: 'css' });
    };
    await selectAll.waitFor();
    await shot('none-selected');
    await copy.hover();
    await shot('tooltip');
    await copy.click();
    await shot('copied');
    await page.waitForTimeout(2000);
    await tick('Drake').check();
    await tick('Rifter').check();
    await shot('selected');
    await page.getByRole('button', { name: 'Select none' }).click();
    await tick('Hurricane').check();
    await selectAll.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await copy.click({ force: true });
    await shot('nothing-to-source');
    await page.getByRole('button', { name: 'Select none' }).click();
    await page.mouse.move(0, 0);
  }
});
