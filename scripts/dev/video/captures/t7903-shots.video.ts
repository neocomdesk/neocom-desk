import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';
import { bookAt } from '../world/market';
import { BASE_PRICE, T } from '../world/catalog';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7903-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 1200 }, mobile: { width: 390, height: 844 } };
test.describe.configure({ mode: 'parallel' });
const FUEL_BLOCKS = { runs: 200, untick: false };
const CHARGES = { runs: 400, untick: true };
const PLANS = [
  { id: 'ice-cheaper', name: 'Helium Fuel Block', blueprintTypeID: 4315, ...FUEL_BLOCKS },
  { id: 'topped-up', name: 'Nitrogen Fuel Block', blueprintTypeID: 4314, ...FUEL_BLOCKS },
  { id: 'direct-cheaper', name: 'Nitrogen Fuel Block', blueprintTypeID: 4314, ...FUEL_BLOCKS },
  { id: 'mixed', name: 'Armor Energizing Charge', blueprintTypeID: 42874, ...CHARGES },
  { id: 'mixed-ice-direct', name: 'Active Shielding Charge', blueprintTypeID: 42883, ...CHARGES },
  { id: 'minerals-only', name: 'Hurricane', blueprintTypeID: 24703, runs: 40, untick: false },
];

const COMPRESSED_ICE = Object.entries(T).flatMap(([key, id]) =>
  /^c(ClearIcicle|BlueIce|GlacialMass|WhiteGlaze|GlareCrust|DarkGlitter|Gelidus|Krystallos)/.test(
    key
  )
    ? [id]
    : []
);
const DEAR_ICE = new Set(['direct-cheaper', 'mixed-ice-direct']);
const usualPrices = COMPRESSED_ICE.map((id) => [id, BASE_PRICE[id]!] as const);

async function deepBooks(page: Page) {
  await page.route(/\/markets\/10000002\/orders/, async (route) => {
    const typeId = Number(new URL(route.request().url()).searchParams.get('type_id'));
    const orders = bookAt(60003760, typeId).map((order) => ({
      ...order,
      volume_remain: 500_000_000,
    }));
    await route.fulfill({ json: orders, headers: { 'x-pages': '1' } });
  });
}

for (const { untick, ...plan } of PLANS) {
  test(plan.id, async ({ page }) => {
    for (const [id, price] of usualPrices) BASE_PRICE[id] = price * (DEAR_ICE.has(plan.id) ? 4 : 1);
    await openWorld(page, './industry/plans', { active: 'mira', warm: true, before: deepBooks });
    await hideSandboxNoise(page);
    await putRows(page, 'buildPlans', [
      {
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
      },
    ]);
    const dialog = page.getByRole('dialog');
    const settled = async () => {
      await dialog.getByText('Pricing the order book…').waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);
    };
    for (const [label, size] of Object.entries(SIZES)) {
      const shoot = (name: string) =>
        page.screenshot({ path: `${OUT}/${plan.id}-${label}${name}.png` });
      await page.setViewportSize(size);
      await page.goto(`./industry/plans/${plan.id}`);
      const open = page.getByRole('button', { name: 'Get from ore or ice' });
      await open.waitFor();
      await open.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(700);
      await shoot('-page');
      await open.click();
      const buy = dialog.getByRole('heading', { name: 'Buy the rest' });
      await buy.waitFor();
      await settled();
      const ticked = dialog.getByRole('checkbox', { checked: true });
      while (untick && (await ticked.count()) > 0) {
        await ticked.first().click();
        await page.waitForTimeout(300);
      }
      await settled();
      await shoot('');
      await buy.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shoot('-buy');
      await dialog.getByRole('button', { name: /How this/ }).click();
      await dialog.getByText(/ship's hold/).scrollIntoViewIfNeeded();
      await shoot('-end');
    }
  });
}
