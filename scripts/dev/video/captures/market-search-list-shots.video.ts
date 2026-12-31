import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(120_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/market-search-list-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};
const SEARCHES = {
  raven: 'raven',
  typo: 'ubiqutous type b',
  wide: 'caldari',
  none: 'zzzzzz',
};

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    test(`market search ${size}`, async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, './market/browser');
      const box = page.getByRole('searchbox', { name: 'Search items' });
      await box.waitFor({ timeout: 90_000 });
      for (const [name, query] of Object.entries(SEARCHES)) {
        await box.fill(query);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${OUT}/${name}-${size}.png`, scale: 'css' });
        if (name === 'wide') {
          const all = page.getByRole('button', { name: /^Show all \(/ });
          if ((await all.count()) === 0) continue;
          await all.click();
          if (size === 'desktop') await page.setViewportSize({ width: 1024, height: 768 });
          await page.waitForTimeout(700);
          await page.screenshot({ path: `${OUT}/wide-all-${size}.png`, scale: 'css' });
          await page.setViewportSize(viewport);
        }
        if (name !== 'raven') continue;
        const chip = page.getByRole('button', { name: /^Ship SKINs/, pressed: false });
        if ((await chip.count()) === 0) continue;
        await chip.click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${OUT}/raven-skins-${size}.png`, scale: 'css' });
      }
    });
  });
}
