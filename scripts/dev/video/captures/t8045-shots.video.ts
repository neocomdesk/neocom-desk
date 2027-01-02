import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { buildHubFillRollup } from '../../../../functions/src/hubFillRollup';
import { DAY_MS } from '../../../../src/lib/age';
import { utcDay } from '../../../../src/engine/localDay';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, REGIONS } from '../world/cast';
import { T } from '../world/catalog';
import { CORS } from '../world/firebaseRoutes';
import { history } from '../world/market';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(420_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8045-shots';
const BEFORE = process.env.SHOTS_BEFORE === '1';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const MOVES = new Map<number, number>([
  [T.mexallon, 0.72],
  [T.retriever, 0.76],
  [T.gila, 0.69],
  [T.tritanium, 1.31],
  [T.hammerheadII, 1.27],
  [T.nanitePaste, 1.44],
  [T.scourgeFury, 1.22],
  [T.damageControlII, 1.36],
]);
const PINNED = [T.drake, T.mexallon, T.rifter, T.retriever, T.pyerite, T.gila];

async function routes(page: Page) {
  await page.route(/\/markets\/\d+\/history/, (route) => {
    const typeId = Number(new URL(route.request().url()).searchParams.get('type_id'));
    const days = history(REGIONS.forge, typeId);
    const last = days[days.length - 1];
    return route.fulfill({
      json: [...days.slice(0, -1), { ...last, average: last.average * (MOVES.get(typeId) ?? 1) }],
    });
  });
  await page.route(/data\.neocomdesk\.com\/hub-fills\/(\d+)\.json/, async (route) => {
    const stationId = Number(/(\d+)\.json/.exec(route.request().url())![1]);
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

const pin = (page: Page) =>
  putRows(page, 'quickbars', [
    {
      id: String(ARDEN.id),
      characterId: ARDEN.id,
      items: PINNED.map((typeId) => ({
        typeId,
        name:
          {
            [T.drake]: 'Drake',
            [T.mexallon]: 'Mexallon',
            [T.rifter]: 'Rifter',
            [T.retriever]: 'Retriever',
            [T.pyerite]: 'Pyerite',
            [T.gila]: 'Gila',
          }[typeId] ?? String(typeId),
      })),
      updatedAt: Date.now(),
    },
  ]);

async function open(page: Page, path: string) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, { before: routes });
  await pin(page);
  await page.reload();
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 90_000 });
}

async function go(page: Page, path: string) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function shot(page: Page, name: string, wait = 5000) {
  await page.waitForTimeout(wait);
  await page
    .getByRole('button', { name: /^dismiss$/i })
    .first()
    .click({ timeout: 1000 })
    .catch(() => undefined);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    test(`market ${size}`, async ({ page }) => {
      await open(page, './market/browser?hub=jita');
      await page.getByTestId('quickbar').scrollIntoViewIfNeeded();
      await shot(page, `browse-${size}`);
      if (!BEFORE) {
        await page.getByRole('button', { name: 'vs 90d', exact: true }).click();
        await shot(page, `browse-sorted-${size}`, 800);
      }
      const views = BEFORE
        ? ['orders', 'history', 'stock', 'hauling', 'appraisal']
        : ['orders', 'history', 'stock', 'station-trading', 'hauling', 'appraisal'];
      for (const view of views) {
        await go(page, `/market/${view}`);
        await page.evaluate(() => window.scrollTo(0, 0));
        await shot(page, `${view}-${size}`, view === 'station-trading' ? 12_000 : 5000);
      }
      if (!BEFORE) {
        await go(page, '/market/station-trading');
        await page.getByRole('button', { name: /, Trade hub$/i }).click();
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/station-hubs-${size}.png`, scale: 'css' });
        await page.getByRole('button', { name: 'Rens VI-8' }).click();
        await shot(page, `station-rens-${size}`, 12_000);
        await page.getByRole('button', { name: /, Trade hub$/i }).click();
        await page.getByRole('button', { name: 'Jita 4-4' }).click();
      }
      await go(page, `/market/browser?type=${T.gila}`);
      await shot(page, `item-${size}`);
    });

    test(`assets ${size}`, async ({ page }) => {
      await open(page, './assets/items/60003832');
      await shot(page, `assets-station-${size}`, 8000);
      await go(page, '/assets/items?all=1');
      await shot(page, `assets-all-${size}`, 8000);
      if (!BEFORE) {
        await page.getByRole('button', { name: 'Ready to sell' }).click();
        await shot(page, `assets-ready-${size}`, 8000);
      }
    });

    test(`settings ${size}`, async ({ page }) => {
      test.skip(BEFORE);
      await open(page, './settings/notifications');
      await page.waitForTimeout(3000);
      await page
        .getByRole(size === 'desktop' ? 'tab' : 'button', { name: /^Market and contracts/ })
        .first()
        .click({ timeout: 10_000 })
        .catch(() => console.log('NO MARKET GROUP'));
      await page
        .getByText('Price zone entered')
        .first()
        .evaluate((row) => row.scrollIntoView({ block: 'center' }), undefined, { timeout: 10_000 })
        .catch(() => console.log('NO ZONE ROW'));
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/settings-${size}.png`, scale: 'css' });
    });
  });
}
