import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7622-shots';
mkdirSync(OUT, { recursive: true });

const DAMAGE_CONTROL_II = 2048;

const PLANS = [
  { id: 'drake', name: 'Drake', blueprintTypeID: 24699, runs: 1 },
  {
    id: 'hurricane',
    name: 'Hurricane (contract)',
    blueprintTypeID: 24703,
    runs: 1,
    productSalePrice: 90_000_000,
  },
  {
    id: 'rifter',
    name: 'Rifter (cheap)',
    blueprintTypeID: 691,
    runs: 10,
    productSalePrice: 150_000,
  },
  { id: 'dc2', name: 'Damage Control II', blueprintTypeID: 2049, runs: 10 },
];

async function noPriceFor(page: Page, typeId: number) {
  await page.route(/market\.fuzzwork\.co\.uk/, async (route) => {
    const types = new URL(route.request().url()).searchParams.get('types') ?? '';
    if (!types.split(',').includes(String(typeId))) return route.fallback();
    const response = await route.fetch().catch(() => null);
    const none = {
      weightedAverage: '0',
      max: '0',
      min: '0',
      stddev: '0',
      median: '0',
      volume: '0',
      orderCount: '0',
      percentile: '0',
    };
    const body = response ? await response.json() : {};
    await route.fulfill({
      json: { ...body, [typeId]: { buy: none, sell: none } },
      headers: { 'access-control-allow-origin': '*' },
    });
  });
}

test('compare saves vs buying', async ({ page }) => {
  await openWorld(page, './industry/plans', {
    active: 'mira',
    warm: false,
    before: (p) => noPriceFor(p, DAMAGE_CONTROL_II),
  });
  await hideSandboxNoise(page);
  await putRows(
    page,
    'buildPlans',
    PLANS.map((plan) => ({
      ...plan,
      characterId: 90000011,
      me: 10,
      te: 20,
      facility: 'npcStation',
      rigLevel: 'none',
      security: 'highsec',
      hubId: 'jita',
      materialSourcing: {},
      updatedAt: Date.now(),
    }))
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./industry/plans');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  for (const plan of PLANS) {
    await page.getByRole('checkbox', { name: `Select ${plan.name} to compare` }).check();
  }
  await page.getByRole('button', { name: /^Compare \(4\)/ }).click();
  await page.getByRole('table', { name: 'Build Plan comparison' }).waitFor();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/desktop-compare.png` });

  await page.getByRole('button', { name: /^Saves vs buying/ }).click();
  await page
    .getByRole('row', { name: /Drake/ })
    .getByText(/(below|above) the buy price/)
    .first()
    .locator('..')
    .hover();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/desktop-sorted-cell-tooltip.png` });

  await page.mouse.move(0, 0);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'About Saves vs buying' }).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/desktop-header-tooltip.png` });

  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  const matrix = page.getByRole('table', { name: 'Build Plan comparison' });
  await matrix.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/mobile-compare.png` });
  await page.getByRole('button', { name: 'About Saves vs buying' }).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/mobile-header-tooltip.png` });
});
