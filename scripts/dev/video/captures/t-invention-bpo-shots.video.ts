import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t-invention-bpo-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 1100 },
  mobile: { width: 390, height: 844 },
} as const;

const T1_BP = 43544;
const T2_BP = 43609;
const FORGE = 10000002;
const DOMAIN = 10000043;
const OUTER_RING = 10000057;
const DATA = 'https://data.neocomdesk.com';

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const sell = (id: number, location: number, system: number, price: number, duration: number) => ({
  duration,
  is_buy_order: false,
  issued: new Date().toISOString(),
  location_id: location,
  min_volume: 1,
  order_id: id,
  price,
  range: 'region',
  system_id: system,
  type_id: T1_BP,
  volume_remain: duration === 365 ? 1_000_000 : 1,
  volume_total: duration === 365 ? 1_000_000 : 1,
});

const BOOKS: Record<number, unknown[]> = {
  [OUTER_RING]: [sell(1, 60012583, 30004568, 2_000_000, 365)],
  [FORGE]: [sell(2, 60003760, 30000142, 3_687_000, 90)],
  [DOMAIN]: [sell(3, 60008494, 30002187, 18_740_000, 90)],
};

const offer = (contractId: number, isBlueprintCopy: boolean, price: number, runs: number) => ({
  contractId,
  regionId: DOMAIN,
  locationId: 60008494,
  typeId: T1_BP,
  price,
  isAuction: false,
  me: 0,
  te: 0,
  runs,
  quantity: 1,
  isBlueprintCopy,
  dateExpired: '2027-06-01T00:00:00Z',
});

const OFFERS = [offer(1, false, 78_000_000, -1), offer(2, true, 1_000_000, 50)];

async function open(page: Page, path: string) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    before: async (p) => {
      await p.route(`${DATA}/contract-offers/**`, (route) =>
        route.request().url().endsWith('index.json')
          ? json(route, {
              lastSyncedAt: Date.now() - 600_000,
              regionIds: [FORGE, DOMAIN],
              types: {
                [T1_BP]: {
                  count: 2,
                  cheapest: 1_000_000,
                  objects: [`contract-offers/types/${T1_BP}.json`],
                },
              },
            })
          : json(route, OFFERS)
      );
      await p.route(/esi\.evetech\.net\/.*markets\/(\d+)\/orders.*type_id=43544/, (route) => {
        const region = Number(/markets\/(\d+)\//.exec(route.request().url())![1]);
        return json(route, BOOKS[region] ?? []);
      });
    },
  });
}

async function shot(page: Page, state: string) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1500);
    await page.screenshot({
      path: `${OUT}/${state}-${name}.png`,
      scale: 'css',
      fullPage: state !== '02-picker',
    });
  }
  await page.setViewportSize(SIZES.desktop);
}

test('missing BPO, picker, applied', async ({ page }) => {
  await open(page, './characters');
  await putRows(page, 'buildPlans', [
    {
      id: 'shot-invention',
      characterId: 90000001,
      name: 'Mining Foreman Burst II',
      blueprintTypeID: T2_BP,
      runs: 10,
      me: 2,
      te: 4,
      facility: 'npcStation',
      security: 'high',
      hubId: 'amarr',
      buildSystemId: 30001376,
      invention: { copyFirst: true, copiesWanted: 5 },
      updatedAt: Date.now(),
    },
  ]);
  await page.goto('./industry/plans/shot-invention');
  const missing = page.getByRole('button', { name: /missing BPO/ });
  await missing.waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await shot(page, '01-missing');
  await missing.click();
  await page.getByRole('dialog').getByText('NPC vendor').first().waitFor({ timeout: 90_000 });
  await shot(page, '02-picker');
  await page.getByRole('dialog').getByText('NPC vendor').first().click();
  await page.getByText('not bought yet').waitFor({ timeout: 30_000 });
  await shot(page, '03-picked');
});

test('pays for itself with a fed Build Plan', async ({ page }) => {
  await open(page, './characters');
  const base = {
    characterId: 90000001,
    me: 2,
    te: 4,
    facility: 'npcStation',
    security: 'high',
    hubId: 'amarr',
    buildSystemId: 30001376,
    updatedAt: Date.now(),
  };
  await putRows(page, 'buildPlans', [
    {
      ...base,
      id: 'shot-fed',
      name: 'Burst II build',
      blueprintTypeID: T2_BP,
      runs: 10,
      productSalePrice: 9_000_000,
    },
    {
      ...base,
      id: 'shot-feeding',
      name: 'Mining Foreman Burst II',
      blueprintTypeID: T2_BP,
      runs: 10,
      materialSourcing: {
        [T1_BP]: {
          acquisitionTierOverride: { me: 0, te: 0, original: true },
          overridePrice: 2_000_000,
        },
      },
      invention: { copyFirst: true, copiesWanted: 5, feedsPlanId: 'shot-fed' },
    },
  ]);
  await page.goto('./industry/plans/shot-feeding');
  await page.getByText('Original pays for itself after').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(8000);
  await shot(page, '04-fed');
});

test('copies bought for attempts', async ({ page }) => {
  await open(page, './characters');
  await putRows(page, 'buildPlans', [
    {
      id: 'shot-bought',
      characterId: 90000001,
      name: 'Mining Foreman Burst II',
      blueprintTypeID: T2_BP,
      runs: 10,
      me: 2,
      te: 4,
      facility: 'npcStation',
      security: 'high',
      hubId: 'amarr',
      buildSystemId: 30001376,
      invention: { copyFirst: false, copiesWanted: 5 },
      updatedAt: Date.now(),
    },
  ]);
  await page.goto('./industry/plans/shot-bought');
  await page.getByText(/Bought T1 copies/).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await shot(page, '05-bought-copies');
});
