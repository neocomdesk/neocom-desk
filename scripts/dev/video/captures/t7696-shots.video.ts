import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { shootAllLanguages } from '../kit/languageShots';
import { hideSandboxNoise } from '../kit/recorder';
import { T } from '../world/catalog';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7696-shots';
mkdirSync(OUT, { recursive: true });

const RECENT = [
  T.largeShieldExtenderII,
  T.heavyMissileLauncherII,
  T.mediumShieldExtenderII,
  T.ballisticControlII,
  T.inertialStabilizersII,
  T.stasisWebifierII,
  T.warpDisruptorII,
  T.damageControlII,
];

async function open(page: Page, width: number, height: number, ids: number[]) {
  await page.setViewportSize({ width, height });
  await hideSandboxNoise(page);
  await openWorld(page, '/market', {
    warm: false,
    settings: [{ key: 'marketRecentItems', value: ids }],
  });
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.waitForTimeout(4000);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });

const clearButton = (page: Page) => page.getByRole('button', { name: 'Clear recent items' });

for (const [width, height, touch] of [
  [1440, 900, false],
  [390, 844, true],
] as const) {
  test.describe(`${width}`, () => {
    test.use({ hasTouch: touch });
    test('every language and state', async ({ page }) => {
      await open(page, width, height, RECENT);
      await expect(clearButton(page)).toBeVisible();
      await shootAllLanguages(page, `${OUT}/list-${width}`);
      if (width === 390) {
        await page.getByRole('button', { name: 'Show all' }).click();
        await shot(page, 'expanded-390');
        await page.getByRole('searchbox').fill('shield');
        await page.waitForTimeout(1500);
        await shot(page, 'typing-390');
        await page.getByRole('searchbox').fill('');
      }
      await clearButton(page).click();
      await page.waitForTimeout(500);
      await shot(page, `empty-${width}`);
    });
  });
}

for (const [width, height] of [
  [320, 700],
  [1024, 800],
] as const) {
  test(`narrow check ${width}`, async ({ page }) => {
    await open(page, width, height, RECENT);
    await shootAllLanguages(page, `${OUT}/list-${width}`);
  });
}

test('open a recent item on desktop', async ({ page }) => {
  await open(page, 1440, 900, RECENT);
  await page.locator(`[data-recent-item-id="${T.damageControlII}"]`).click();
  await page.waitForTimeout(3000);
  console.log('focused:', await page.evaluate(() => document.activeElement?.tagName));
  await shot(page, 'item-1440');
});
