import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7753-shots';
mkdirSync(OUT, { recursive: true });

const RENS = './overview?info=place-30002510';

async function capture(page: Page, file: string, ready: RegExp) {
  for (const [suffix, size] of [
    ['desktop', { width: 1440, height: 960 }],
    ['mobile', { width: 390, height: 844 }],
  ] as const) {
    await page.setViewportSize(size);
    const line = page.getByRole('dialog').getByText(ready).first();
    await line.waitFor({ timeout: 60_000 });
    await line.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${file}-${suffix}.png`, scale: 'css' });
  }
}

test('planet rows', async ({ page }) => {
  await hideSandboxNoise(page);
  await openWorld(page, RENS, { warm: false });
  await capture(page, 'planet-rows', /km wide/);
});

test('planet counts fallback', async ({ page }) => {
  await hideSandboxNoise(page);
  await openWorld(page, RENS, {
    warm: false,
    before: async (p) => {
      await p.route('**/data/pi-planet-radius.json*', (route) =>
        route.fulfill({ status: 500, contentType: 'text/plain', body: 'down' })
      );
    },
  });
  await capture(page, 'planet-counts', /(Barren|Temperate|Gas) \d/);
});
