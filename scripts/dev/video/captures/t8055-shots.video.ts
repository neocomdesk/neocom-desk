import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { T } from '../world/catalog';
import { bookAt } from '../world/market';
import { openWorld } from '../world/world';
import { STATIONS } from '../world/cast';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8055-shots';
const BASELINE = process.env.T8055_BASELINE === '1';
mkdirSync(OUT, { recursive: true });

const LONETREK = 10000016;
const STRUCTURES = [
  { id: 1030000000001, name: 'Nourvukaiken - Lantern Exchange', systemId: 30001376, typeId: 35834 },
  { id: 1030000000002, name: 'Tunttaras - Salt Market', systemId: 30001379, typeId: 35833 },
  { id: 1030000000003, name: 'Nourvukaiken - Members Only', systemId: 30001376, typeId: 35833 },
  {
    id: 1030000000004,
    name: 'Sarekuwa - Night Shift Freeport With A Very Long Name',
    systemId: 30001376,
    typeId: 35834,
  },
];
const REFUSED = 1030000000003;
const BROKEN = 1030000000004;

async function installStructures(page: Page): Promise<void> {
  await page.route(/\/data\/market\/marketStructures\.json/, (route) =>
    route.fulfill({ json: STRUCTURES })
  );
  await page.route(/\/markets\/structures\/(\d+)/, (route) => {
    const id = Number(/structures\/(\d+)/.exec(route.request().url())![1]);
    if (id === REFUSED) return route.fulfill({ status: 403, json: { error: 'Forbidden' } });
    if (id === BROKEN) return route.fulfill({ status: 500, json: { error: 'Down' } });
    const step = id === STRUCTURES[0].id ? 0.94 : 1.02;
    return route.fulfill({
      headers: { 'X-Pages': '1' },
      json: bookAt(STATIONS.nourvukaiken, T.tritanium)
        .slice(0, 6)
        .map((order, index) => ({
          ...order,
          system_id: undefined,
          order_id: id + 100 + index,
          location_id: id,
          price: Number((order.price * step).toFixed(2)),
        })),
    });
  });
  await page.route(/\/characters\/\d+\/search/, (route) =>
    route.fulfill({ json: { structure: [STRUCTURES[1].id] } })
  );
  await page.route(/\/universe\/structures\/(\d+)/, (route) => {
    const id = Number(/structures\/(\d+)/.exec(route.request().url())![1]);
    const row = STRUCTURES.find((entry) => entry.id === id);
    if (!row || id === REFUSED) return route.fulfill({ status: 403, json: { error: 'Forbidden' } });
    return route.fulfill({
      json: { name: row.name, solar_system_id: row.systemId, type_id: row.typeId, owner_id: 1 },
    });
  });
}

const SIZES = {
  '1440': { viewport: { width: 1440, height: 960 }, hasTouch: false },
  '390': { viewport: { width: 390, height: 844 }, hasTouch: true },
};

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    test(`structures ${size}`, async ({ page }) => {
      await openWorld(page, `./market/browser?type=${T.tritanium}&region=${LONETREK}`, {
        warm: false,
        before: installStructures,
      });
      await hideSandboxNoise(page);
      await page.getByRole('tab', { name: 'Order book' }).waitFor({ timeout: 90_000 });
      if (!BASELINE)
        await page
          .getByRole('button', { name: /player structures? checked/i })
          .waitFor({ timeout: 60_000 });
      await page.waitForTimeout(BASELINE ? 4000 : 1000);
      await page.screenshot({ path: `${OUT}/book-${size}.png` });
      if (BASELINE) return;
      await page.getByRole('button', { name: /player structures?/i }).click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/dialog-${size}.png` });
      const name = page.getByPlaceholder('Structure name');
      await name.fill('Sa');
      await page.waitForTimeout(600);
      if (await page.getByText(/no match/i).isVisible())
        throw new Error('no match before a search');
      await name.fill('Salt');
      await page.getByRole('option', { name: 'Tunttaras - Salt Market' }).click();
      await page.getByRole('button', { name: 'Remove Tunttaras - Salt Market' }).waitFor();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/added-${size}.png` });
    });

    if (!BASELINE)
      test(`missing permission ${size}`, async ({ page }) => {
        await openWorld(page, `./market/browser?type=${T.tritanium}&region=${LONETREK}`, {
          warm: false,
          before: installStructures,
          scopes: ['publicData', 'esi-skills.read_skills.v1', 'esi-universe.read_structures.v1'],
        });
        await hideSandboxNoise(page);
        await page.getByRole('tab', { name: 'Order book' }).waitFor({ timeout: 90_000 });
        await page.waitForTimeout(4000);
        await page.getByRole('button', { name: /player structures?/i }).click();
        await page.getByRole('dialog').waitFor();
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/permission-${size}.png` });
      });
  });
}
