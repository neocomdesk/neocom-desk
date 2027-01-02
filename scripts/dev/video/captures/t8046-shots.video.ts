import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { buildHubFillRollup } from '../../../../functions/src/hubFillRollup';
import { DAY_MS } from '../../../../src/lib/age';
import { utcDay } from '../../../../src/engine/localDay';
import { hideSandboxNoise } from '../kit/recorder';
import { CORS } from '../world/firebaseRoutes';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8046-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

async function publicFills(page: Page, published: boolean) {
  await page.route(/data\.neocomdesk\.com\/hub-fills\/(\d+)\.json/, async (route) => {
    const stationId = Number(/(\d+)\.json/.exec(route.request().url())![1]);
    if (!published) return route.fulfill({ status: 404, headers: CORS, body: '' });
    const days = [];
    for (let back = 1; back <= 14 && days.length < 7; back += 1) {
      const day = utcDay(Date.now() - back * DAY_MS);
      const response = await page.request.get(
        `https://data.neocomdesk.com/hub-activity/${stationId}/${day}.json`
      );
      if (response.ok()) days.push(await response.json());
    }
    await route.fulfill({ headers: CORS, json: buildHubFillRollup(stationId, days) });
  });
  await page.route(/data\.neocomdesk\.com\/hauling-books\//, async (route) => {
    const response = await page.request.get(route.request().url());
    await route.fulfill({ headers: CORS, json: await response.json() });
  });
}

async function open(page: Page, size: keyof typeof SIZES, published = true) {
  await page.setViewportSize(SIZES[size]);
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, '/market/station-trading', {
    before: (p) => publicFills(p, published),
  });
  await page.getByRole('heading', { level: 1 }).waitFor();
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(2500);
  await page
    .getByRole('button', { name: /dismiss/i })
    .first()
    .click({ timeout: 1000 })
    .catch(() => undefined);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

for (const size of ['desktop', 'mobile'] as const) {
  test(`station trading ${size}`, async ({ page }) => {
    await open(page, size);
    await page.getByRole('table').waitFor({ timeout: 60_000 });
    await shot(page, `list-${size}`);
    await page.getByLabel('Budget').fill('2b');
    await page.getByLabel('Budget').blur();
    await page.getByRole('button', { name: 'How station trading is worked out' }).focus();
    await shot(page, `budget-${size}`);
    if (size === 'mobile') {
      await page.getByRole('button', { name: 'Prices', exact: true }).click();
      await shot(page, `budget-prices-${size}`);
      await page.getByRole('button', { name: 'Per day', exact: true }).click();
      await shot(page, `budget-fills-${size}`);
    }
    await page.getByRole('button', { name: 'How station trading is worked out' }).click();
    await shot(page, `how-${size}`);
  });

  test(`no fill figures ${size}`, async ({ page }) => {
    await open(page, size, false);
    await page.getByText('No recent fill figures').waitFor({ timeout: 60_000 });
    await shot(page, `no-data-${size}`);
  });
}
