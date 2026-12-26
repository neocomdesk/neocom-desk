import { mkdirSync } from 'node:fs';
import { test, type Page, type Route } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { BASE_PRICE } from '../world/catalog';
import { worldNow } from '../world/clock';
import { bookAt } from '../world/market';
import { openWorld } from '../world/world';
import { STATIONS } from '../world/cast';

const OUT = process.env.VIDEO_OUT ?? '.cache/lpstore-after';
mkdirSync(OUT, { recursive: true });
test.setTimeout(240_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
];

const CALDARI_NAVY = 1000035;
const BALLISTIC_BPC_OFFER = 81006;

type Offer = [number, number, number, number, number, [number, number][]];

const CALDARI_OFFERS: Offer[] = [
  [81001, 23009, 5000, 1_600_000, 1_600, [[222, 5000]]],
  [81002, 27441, 5000, 2_400_000, 2_400, [[209, 5000]]],
  [81003, 15681, 1, 20_000_000, 20_000, [[22291, 1]]],
  [81004, 17619, 1, 8_000_000, 8_000, [[603, 1]]],
  [81005, 17634, 1, 80_000_000, 120_000, [[621, 1]]],
  [BALLISTIC_BPC_OFFER, 15682, 10, 15_000_000, 15_000, []],
  [81007, 17620, 3, 6_000_000, 9_000, [[603, 3]]],
  [81008, 31930, 1, 14_000_000, 14_000, []],
  [81009, 15887, 1, 9_000_000, 9_000, []],
  [81010, 15675, 1, 4_000_000, 4_000, []],
  [81011, 31872, 1, 6_000_000, 6_000, [[2456, 5]]],
  [81012, 17636, 1, 250_000_000, 400_000, [[638, 1]]],
];

const STORES = [
  { corporationId: CALDARI_NAVY, systemIds: [30001376, 30000142], offers: CALDARI_OFFERS },
  {
    corporationId: 1000084,
    systemIds: [30002187],
    offers: [
      [82001, 15681, 1, 22_000_000, 30_000, []],
      [82002, 15675, 1, 4_000_000, 6_000, []],
    ] as Offer[],
  },
  {
    corporationId: 1000120,
    systemIds: [30002659],
    offers: [
      [83001, 15887, 1, 9_000_000, 7_500, []],
      [83002, 31872, 1, 6_000_000, 5_000, []],
      [83003, 31930, 1, 14_000_000, 16_000, []],
    ] as Offer[],
  },
  {
    corporationId: 1000051,
    systemIds: [30002510],
    offers: [
      [84001, 27441, 5000, 2_400_000, 3_200, []],
      [84002, 23009, 5000, 1_600_000, 2_100, []],
    ] as Offer[],
  },
  {
    corporationId: 1000125,
    systemIds: [30000142],
    offers: [[85001, 17619, 1, 8_000_000, 11_000, []]] as Offer[],
  },
];

const PRICES: Record<number, number> = {
  222: 14,
  209: 118,
  23009: 640,
  27441: 1_150,
  22291: 1_240_000,
  15681: 92_000_000,
  603: 420_000,
  17619: 29_000_000,
  621: 11_500_000,
  17634: 320_000_000,
  15682: 88_000_000,
  17620: 24_000_000,
  31930: 48_000_000,
  15887: 27_000_000,
  15675: 9_500_000,
  2456: 9_000,
  31872: 16_500_000,
  638: 190_000_000,
  17636: 690_000_000,
};
Object.assign(BASE_PRICE, PRICES);

const PER_DAY: Record<number, number> = {
  23009: 2_400_000,
  27441: 850_000,
  15681: 64,
  17619: 21,
  17634: 6,
  15682: 0.4,
  17620: 1.6,
  31930: 12,
  15887: 33,
  15675: 118,
  31872: 0.1,
  17636: 2,
};

const CORP_NAMES: Record<number, string> = {
  [CALDARI_NAVY]: 'Caldari Navy',
  1000084: 'Amarr Navy',
  1000120: 'Federation Navy',
  1000051: 'Republic Fleet',
  1000125: 'CONCORD',
};

const BALANCES = [
  { corporation_id: CALDARI_NAVY, loyalty_points: 186_450 },
  { corporation_id: 1000120, loyalty_points: 12_300 },
  { corporation_id: 1000084, loyalty_points: 2_100 },
];

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });
const esi = (path: string) =>
  new RegExp(`^https://esi\\.evetech\\.net/(?:[^/]+/)?${path}/?(?:\\?.*)?$`);

const toEsi = ([offer_id, type_id, quantity, isk_cost, lp_cost, required]: Offer) => ({
  offer_id,
  type_id,
  quantity,
  isk_cost,
  lp_cost,
  required_items: required.map(([id, count]) => ({ type_id: id, quantity: count })),
});

const SHALLOW_BUYERS = 15681;

async function installBooks(page: Page) {
  const outputs = new Set(CALDARI_OFFERS.map((offer) => offer[1]));
  await page.route(esi('markets/10000002/orders'), (route) => {
    const typeId = Number(new URL(route.request().url()).searchParams.get('type_id'));
    if (!outputs.has(typeId)) return route.fallback();
    const orders = bookAt(STATIONS.jita, typeId).map((order) =>
      order.is_buy_order
        ? {
            ...order,
            volume_total: typeId === SHALLOW_BUYERS ? 2 : 5_000_000,
            volume_remain: typeId === SHALLOW_BUYERS ? 2 : 5_000_000,
          }
        : order
    );
    return json(route, orders);
  });
}

async function installLp(page: Page) {
  await installBooks(page);
  await page.route('https://data.neocomdesk.com/lp-store-offers/snapshot.json', (route) =>
    json(route, { lastSyncedAt: worldNow() - 3_600_000, rows: STORES })
  );
  await page.route('https://data.neocomdesk.com/lp-store-volume/*.json', (route) =>
    json(route, { lastSyncedAt: worldNow() - 3_600_000, perDay: PER_DAY })
  );
  for (const store of STORES) {
    await page.route(esi(`loyalty/stores/${store.corporationId}/offers`), (route) =>
      json(route, store.offers.map(toEsi))
    );
  }
  for (const [id, name] of Object.entries(CORP_NAMES)) {
    await page.route(esi(`corporations/${id}`), (route) =>
      json(route, { name, ticker: 'NPC', member_count: 0, ceo_id: 1, tax_rate: 0 })
    );
  }
  await page.route(esi('characters/\\d+/loyalty/points'), (route) => json(route, BALANCES));
}

async function open(
  page: Page,
  path: string,
  size: (typeof SIZES)[number],
  visitor = false,
  settings: { key: string; value: unknown }[] = []
) {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.setViewportSize({ width: size.width, height: size.height });
  await hideSandboxNoise(page);
  await openWorld(page, path, { warm: false, visitor, settings, before: installLp });
}

async function shot(page: Page, name: string, size: (typeof SIZES)[number]) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (wide > 0) console.log(`OVERFLOW ${name} ${size.name} ${wide}px`);
  await page.screenshot({ path: `${OUT}/${name}-${size.name}.png`, scale: 'css' });
}

const offersReady = (page: Page) =>
  page.getByText('Ballistic Control System').first().waitFor({ timeout: 90_000 });

for (const size of SIZES) {
  test(`landing ${size.name}`, async ({ page }) => {
    await open(page, './wallet/lp-store', size);
    await page.getByText('Federation Navy').first().waitFor({ timeout: 90_000 });
    await shot(page, 'landing-stores', size);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await shot(page, 'landing-stores-filters', size);
    await page.goto('./wallet/lp-store?view=offers');
    await offersReady(page);
    await shot(page, 'landing-offers', size);
  });

  test(`store ${size.name}`, async ({ page }) => {
    await open(page, `./wallet/lp-store/${CALDARI_NAVY}`, size);
    await offersReady(page);
    await shot(page, 'store', size);
    await page.goto(`./wallet/lp-store/${CALDARI_NAVY}?offer=${BALLISTIC_BPC_OFFER}`);
    await offersReady(page);
    await shot(page, 'store-detail-blueprint', size);
    await page.goto(`./wallet/lp-store/${CALDARI_NAVY}?offer=81003`);
    await offersReady(page);
    await shot(page, 'store-detail-required', size);
  });

  test(`visitor ${size.name}`, async ({ page }) => {
    await open(page, `./wallet/lp-store/${CALDARI_NAVY}`, size, true);
    await offersReady(page);
    await shot(page, 'store-visitor', size);
  });
}

const withLpReady = (page: Page) =>
  page
    .getByText(/d to sell/)
    .or(page.getByRole('img', { name: /have buyers/ }))
    .first()
    .waitFor({ timeout: 60_000 });

async function editLp(page: Page) {
  await page.getByRole('button', { name: 'Edit your LP' }).click();
  const input = page.getByRole('textbox', { name: 'Edit your LP' });
  await input.waitFor({ timeout: 10_000 });
  return input;
}

async function revealWithLp(page: Page) {
  await page
    .getByText(/d to sell/)
    .or(page.getByRole('img', { name: /have buyers/ }))
    .first()
    .scrollIntoViewIfNeeded();
}

for (const size of SIZES) {
  test(`with lp ${size.name}`, async ({ page }) => {
    await open(page, `./wallet/lp-store/${CALDARI_NAVY}`, size);
    await offersReady(page);
    await withLpReady(page);
    await shot(page, 'store-withlp', size);
    await revealWithLp(page);
    await shot(page, 'store-withlp-scrolled', size);
    await page.goto(`./wallet/lp-store/${CALDARI_NAVY}`);
    await offersReady(page);
    await editLp(page);
    await shot(page, 'store-lp-edit', size);
  });

  test(`with lp instant ${size.name}`, async ({ page }) => {
    await open(page, `./wallet/lp-store/${CALDARI_NAVY}`, size, false, [
      { key: 'loyaltyStorePriceBasis', value: 'buy' },
    ]);
    await offersReady(page);
    await withLpReady(page);
    await page
      .getByRole('img', { name: /have buyers/ })
      .first()
      .waitFor({ timeout: 60_000 });
    console.log(
      'BUYERSTAKE',
      size.name,
      await page.getByRole('img', { name: /have buyers/ }).count()
    );
    await shot(page, 'store-withlp-instant', size);
    await page
      .getByRole('img', { name: /have buyers/ })
      .first()
      .scrollIntoViewIfNeeded();
    await shot(page, 'store-withlp-instant-scrolled', size);
  });

  test(`visitor typed ${size.name}`, async ({ page }) => {
    await open(page, `./wallet/lp-store/${CALDARI_NAVY}`, size, true);
    await offersReady(page);
    const input = await editLp(page);
    await input.fill('250000');
    await input.press('Enter');
    await withLpReady(page);
    await shot(page, 'store-visitor-typed', size);
    await revealWithLp(page);
    await shot(page, 'store-visitor-typed-scrolled', size);
  });

  test(`agent filters ${size.name}`, async ({ page }) => {
    await open(page, './wallet/lp-store', size);
    await page.getByText('Federation Navy').first().waitFor({ timeout: 90_000 });
    await page.getByRole('button', { name: /^Filters/ }).click();
    await page.getByText('Agent level').first().scrollIntoViewIfNeeded();
    await shot(page, 'landing-agent-filters-panel', size);
    await page.goto('./wallet/lp-store?agentLevel=4&agentDivision=security&agentSec=highsec');
    await page.getByText('Caldari Navy').first().waitFor({ timeout: 90_000 });
    await shot(page, 'landing-agent-filters-applied', size);
  });
}
