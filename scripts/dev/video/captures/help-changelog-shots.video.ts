import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/help-changelog-shots';
mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`change log tab ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, './help/changelog', { warm: false });
    await page.getByRole('button', { name: /2026/ }).first().waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${size}.png`, scale: 'css' });
  });
}
