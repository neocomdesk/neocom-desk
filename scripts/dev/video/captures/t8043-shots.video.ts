import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, STATIONS } from '../world/cast';
import { BASE_PRICE } from '../world/catalog';
import { blueprints } from '../world/industry';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8043-shots';
mkdirSync(OUT, { recursive: true });

const FORMULAS: readonly (readonly [number, number])[] = [
  [46206, 2],
  [46204, 1],
  [46205, 1],
  [46208, 1],
  [46209, 3],
  [46211, 1],
];
const SOLD_PER_DAY = {
  16670: 900_000,
  16671: 700_000,
  16673: 600_000,
  16678: 250_000,
  16679: 5_000_000,
  16681: 120_000,
};

for (const fuel of [4051, 4246, 4247, 4312]) BASE_PRICE[fuel] = 21_000;
for (const moon of [16654, 16655, 16656, 16658, 16659, 16660, 16661, 16662, 16665, 16667]) {
  BASE_PRICE[moon] = 7_800;
}
Object.assign(BASE_PRICE, {
  16670: 210,
  16671: 195,
  16673: 265,
  16678: 420,
  16679: 905,
  16681: 2_350,
});

const LOCATION = {
  key: 'sync.industryReactionFacilityDefaults',
  value: {
    facility: 'tatara',
    rigFit: [],
    facilityTaxPct: null,
    security: 'lowsec',
    buildSystemId: 30002813,
    buildSystemName: 'Tama',
    setOnPlanPage: true,
  },
};

async function open(page: Page, located = true): Promise<void> {
  await openWorld(page, './industry/opportunities', {
    warm: false,
    settings: located ? [LOCATION] : [],
    before: async (target) => {
      await target.route('**/lp-store-volume/*.json', (route) =>
        route.fulfill({ json: { lastSyncedAt: Date.now(), perDay: SOLD_PER_DAY } })
      );
      await target.route(`**/characters/${ARDEN.id}/blueprints**`, (route) =>
        route.fulfill({
          json: [
            ...blueprints(ARDEN.id),
            ...FORMULAS.map(([typeId, quantity], index) => ({
              item_id: 3_999_999_000 + index,
              type_id: typeId,
              runs: -1,
              material_efficiency: 0,
              time_efficiency: 0,
              quantity,
              location_id: STATIONS.tunttaras,
              location_flag: 'Hangar',
            })),
          ],
        })
      );
    },
  });
  await hideSandboxNoise(page);
  await page.getByText('Fullerides').first().waitFor();
  await page.waitForTimeout(3000);
  await page
    .getByRole('button', { name: 'Dismiss' })
    .first()
    .click({ timeout: 3000 })
    .catch(() => {});
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

async function openMix(page: Page, width: number): Promise<boolean> {
  const desktop = width > 900;
  const trigger = desktop
    ? page.getByRole('button', { name: 'What should I react?' })
    : page.getByRole('button', { name: /Build Opportunities/ }).last();
  if ((await trigger.count()) === 0) return false;
  await trigger.click();
  if (desktop) return true;
  const item = page.getByRole('menuitem', { name: 'What should I react?' });
  if ((await item.count()) === 0) return false;
  await shot(page, `menu-${width}`);
  await item.click();
  return true;
}

async function shootStates(page: Page, width: number): Promise<void> {
  await page.getByText('Fullerides').first().scrollIntoViewIfNeeded();
  await page
    .getByText('Fullerides')
    .first()
    .evaluate((el) => el.closest('section')?.scrollIntoView({ block: 'start' }));
  await shot(page, `page-${width}`);
  if (!(await openMix(page, width))) return;
  const budget = page.getByLabel('Budget (ISK)');
  await budget.waitFor();
  await shot(page, `empty-${width}`);
  await budget.fill('600000000');
  await budget.blur();
  await page.getByRole('button', { name: 'Copy shopping list' }).waitFor();
  await shot(page, `result-${width}`);
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [360, 780],
] as const) {
  test(`mix ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await shootStates(page, width);
  });

  test(`no location ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, false);
    if (!(await openMix(page, width))) return;
    await page.getByText('No reaction location set').waitFor();
    await shot(page, `nolocation-${width}`);
  });
}
