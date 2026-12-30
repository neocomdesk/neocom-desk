import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB15 } from '../scenes/b15-assets-items/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/assets-search-table-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, hasTouch: false },
  narrow: { viewport: { width: 1024, height: 768 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const STATES = {
  search: './assets/items?q=Drake',
  everyone: './assets/items?q=Hurricane&chars=all',
  'all-items': './assets/items?all=1&chars=all',
};

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    for (const [state, path] of Object.entries(STATES)) {
      test(`assets ${state} ${size}`, async ({ page }) => {
        await hideSandboxNoise(page);
        await openB15(page, path);
        await page.getByTestId('assets-match-totals').waitFor({ timeout: 90_000 });
        await page.waitForTimeout(4000);
        await page.screenshot({ path: `${OUT}/${state}-${size}.png`, scale: 'css' });
      });
    }
  });
}
