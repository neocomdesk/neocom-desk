import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { mockPlannerColonies, type Colony } from '../../../../e2e/support/piColonies';
import type { PiData } from '../../../../src/sde/types';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7755-shots';
mkdirSync(OUT, { recursive: true });

const OFFICE = 1_090_000_000_103;
const ROBOTICS = 9848;
const COOLANT = 9832;
const pi = JSON.parse(readFileSync('public/data/pi.json', 'utf8')) as PiData;
const coolant = pi.schematics[String(COOLANT)]!;

const COLONIES: Colony[] = [40009077, 40009080].map((planetId, i) => ({
  planetId,
  systemId: 30000142,
  type: ['barren', 'temperate'][i]!,
  level: 4,
  extracts: [],
  heads: 0,
}));

const DETAIL = {
  pins: [
    {
      pin_id: 1,
      type_id: 2256,
      latitude: 0.4,
      longitude: 1.4,
      contents: [{ type_id: coolant.inputs[0]!.typeID, amount: 3200 }],
    },
    {
      pin_id: 2,
      type_id: 2480,
      latitude: 0.42,
      longitude: 1.4,
      schematic_id: coolant.schematicId,
    },
  ],
  links: [],
  routes: [],
};

const STOCK = [ROBOTICS, COOLANT].map((type_id, i) => ({
  item_id: 1_090_000_001_000 + i,
  type_id,
  quantity: [1200, 480][i],
  location_id: OFFICE,
  location_flag: 'Hangar',
  location_type: 'item',
  is_singleton: false,
}));

async function open(page: Page, colonies: Colony[]) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './assets', {
    overview: false,
    warm: false,
    before: async (p) => {
      await mockPlannerColonies(p, colonies);
      await p.route('https://esi.evetech.net/characters/*/planets/*', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DETAIL),
        })
      );
      await p.route(/esi\.evetech\.net\/characters\/\d+\/assets\/?(\?.*)?$/, (route) => {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'x-pages': '1', 'access-control-expose-headers': 'x-pages' },
          body: JSON.stringify(STOCK),
        });
      });
    },
  });
}

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    console.log('OVERFLOW', name);
}

async function settle(page: Page) {
  const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
  await dismiss.click({ timeout: 5000 }).catch(() => {});
}

const more = (page: Page) => page.getByRole('button', { name: /^More actions for/ }).last();

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 900 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);
    test(`link ${size}`, async ({ page }) => {
      await open(page, COLONIES);
      await expect(page.getByText(/Unknown location/).first()).toBeVisible({ timeout: 90_000 });
      await settle(page);
      await more(page).click();
      await shoot(page, `menu-${size}`);
      await page.getByRole('menuitem', { name: 'Link to planet' }).click();
      await expect(page.getByLabel('Planet', { exact: true })).toBeVisible();
      await shoot(page, `dialog-${size}`);
      await page.getByRole('button', { name: 'Link', exact: true }).click();
      await expect(page.getByText(/^Customs office, /).first()).toBeVisible();
      await shoot(page, `linked-${size}`);
      await more(page).click();
      await page.getByRole('menuitem', { name: 'Change linked planet' }).click();
      await expect(page.getByLabel('Planet', { exact: true })).toBeVisible();
      await shoot(page, `change-${size}`);
      await page.goto('./planetary-industry/colonies');
      const card = page.getByRole('button', { name: /^Show details for/ });
      await expect(card.first()).toBeVisible({ timeout: 60_000 });
      await settle(page);
      const cards = await card.count();
      for (let i = 0; i < cards; i++) await card.nth(i).click();
      const title = page.getByText('In the customs office');
      await expect(title).toHaveCount(1);
      await title.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await shoot(page, `colony-${size}`);
    });
    test(`no colonies ${size}`, async ({ page }) => {
      await open(page, []);
      await expect(page.getByText(/Unknown location/).first()).toBeVisible({ timeout: 90_000 });
      await settle(page);
      await more(page).click();
      await page.getByRole('menuitem', { name: 'Link to planet' }).click();
      await expect(page.getByText(/have no colonies/)).toBeVisible();
      await shoot(page, `no-colonies-${size}`);
    });
  });
}
