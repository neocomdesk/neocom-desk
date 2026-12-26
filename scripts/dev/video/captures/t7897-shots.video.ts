import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { REGIONS, STATIONS } from '../world/cast';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7897-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const RIFTER_BLUEPRINT = 691;
const MERLIN_BLUEPRINT = 692;
const DAY_MS = 86_400_000;

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  });

const OFFERS = [
  { price: 1, requestsItems: true },
  { price: 0, requestsItems: true },
  { price: 2_000_000, requestsItems: true, bundle: true },
  { price: 1_000_000, requestedPlex: 25 },
  { price: 900_000, isAuction: true, buyout: 1_900_000, requestsItems: true },
  { price: 1_400_000 },
  { price: 1_550_000 },
  { price: 1_600_000 },
  { price: 1_750_000 },
  { price: 2_100_000 },
].flatMap(({ bundle, ...offer }, i) => {
  const row = {
    contractId: 789_700 + i,
    regionId: REGIONS.forge,
    locationId: STATIONS.jita,
    typeId: RIFTER_BLUEPRINT,
    isAuction: false,
    isBlueprintCopy: true,
    me: 10,
    te: 20,
    runs: 10,
    quantity: 1,
    lineCount: bundle ? 2 : 1,
    dateExpired: Date.now() + (3 + i) * DAY_MS,
    ...offer,
  };
  return bundle ? [row, { ...row, typeId: MERLIN_BLUEPRINT }] : [row];
});

const offersOf = (typeId: number) => OFFERS.filter((offer) => offer.typeId === typeId);

const offerIndexEntry = (typeId: number) => ({
  count: offersOf(typeId).length,
  cheapest: 1,
  objects: [`contract-offers/types/${typeId}.json`],
});

async function mockPublicContracts(page: Page): Promise<void> {
  await page.route('https://data.neocomdesk.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/contract-offers/index.json')) {
      return json(route, {
        lastSyncedAt: Date.now() - 600_000,
        regionIds: [REGIONS.forge],
        types: {
          [RIFTER_BLUEPRINT]: offerIndexEntry(RIFTER_BLUEPRINT),
          [MERLIN_BLUEPRINT]: offerIndexEntry(MERLIN_BLUEPRINT),
        },
      });
    }
    const typeId = url.match(/\/contract-offers\/types\/(\d+)\.json/)?.[1];
    if (typeId) return json(route, offersOf(Number(typeId)));
    return route.fallback();
  });
  await page.route('**/contracts/public/items/**', (route) =>
    json(route, [
      {
        record_id: 1,
        type_id: RIFTER_BLUEPRINT,
        quantity: 1,
        is_included: true,
        is_blueprint_copy: true,
        material_efficiency: 10,
        time_efficiency: 20,
        runs: 10,
      },
      { record_id: 2, type_id: 34, quantity: 5_000_000, is_included: false },
    ])
  );
}

for (const [label, size] of Object.entries(SIZES)) {
  test(`blueprint contracts, ${label}`, async ({ page }) => {
    const shoot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${label}.png` });
    await openWorld(page, './', { warm: false, before: mockPublicContracts });
    await page.setViewportSize(size);
    await page.goto(`./industry/sourcing?sourcing.type=${RIFTER_BLUEPRINT}&sourcing.src=contract`);
    await hideSandboxNoise(page);
    await page.getByText('Asking for goods').or(page.getByText('25 PLEX')).first().waitFor();
    await page.waitForTimeout(1500);
    await page
      .getByRole('button', { name: /^Clear blueprint filter/ })
      .evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await shoot('summary');
    const table = page.getByRole('table', { name: 'BPC Sourcing' });
    await table.scrollIntoViewIfNeeded();
    await table.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(300);
    await shoot('list');
    const goodsRows = table.getByRole('row').filter({ hasText: 'Asking for goods' });
    await goodsRows.filter({ hasText: 'buyout' }).click();
    await page.waitForTimeout(1500);
    await shoot('detail');
  });
}
