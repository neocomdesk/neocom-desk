import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7638-shots';
mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`fleet op dialog ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, './fleets', { warm: false });
    await page
      .getByRole('button', { name: /^new( (fleet )?op)?$/i })
      .first()
      .click();
    await page.getByRole('dialog').waitFor();
    await shoot(page, `${size}-private`);
    await page.getByRole('radio', { name: /my corp/i }).check();
    await shoot(page, `${size}-corp-post-on`);
    await page.getByRole('checkbox', { name: /post to discord/i }).uncheck();
    await shoot(page, `${size}-corp-post-off`);
  });
}
