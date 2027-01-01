import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { REGIONS, ARDEN } from '../world/cast';
import { T } from '../world/catalog';
import { history } from '../world/market';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(180_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8045-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const LOW = new Map<number, number>([
  [T.mexallon, 0.72],
  [T.retriever, 0.76],
  [T.gila, 0.69],
]);
const HIGH = new Map<number, number>([
  [T.tritanium, 1.31],
  [T.hammerheadII, 1.27],
  [T.nanitePaste, 1.44],
  [T.scourgeFury, 1.22],
  [T.damageControlII, 1.36],
]);
const PINNED = [...LOW.keys(), T.drake, T.rifter, T.pyerite];

async function moves(page: Page, failing: number | null = null) {
  await page.route(/\/markets\/\d+\/history/, (route) => {
    const typeId = Number(new URL(route.request().url()).searchParams.get('type_id'));
    const days = history(REGIONS.forge, typeId);
    const last = days[days.length - 1];
    if (typeId === failing) return route.fulfill({ status: 500, json: {} });
    const factor = LOW.get(typeId) ?? HIGH.get(typeId) ?? 1;
    return route.fulfill({
      json: [...days.slice(0, -1), { ...last, average: last.average * factor }],
    });
  });
}

const pin = (page: Page) =>
  putRows(page, 'quickbars', [
    {
      id: String(ARDEN.id),
      characterId: ARDEN.id,
      items: PINNED.map((typeId) => ({ typeId, name: String(typeId) })),
      updatedAt: Date.now(),
    },
  ]);

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    test(`market ${size}`, async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, './market/browser?hub=jita');
      await page.getByRole('tab').first().waitFor({ timeout: 90_000 });
      await page.waitForTimeout(5000);
      await page.screenshot({ path: `${OUT}/market-${size}.png`, scale: 'css' });
    });

    for (const state of ['zones', 'empty', 'unread'] as const) {
      test(`${state} ${size}`, async ({ page }) => {
        await hideSandboxNoise(page);
        await openWorld(page, './market/zones', {
          before: () => moves(page, state === 'unread' ? T.nanitePaste : null),
        });
        if (state !== 'empty') {
          await pin(page);
          await page.reload();
        }
        await page.getByRole('checkbox').first().waitFor({ timeout: 90_000 });
        await page.waitForTimeout(2500);
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({ ...viewport, height: Math.max(height, viewport.height) });
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${state}-${size}.png`, scale: 'css' });
      });
    }
  });
}
