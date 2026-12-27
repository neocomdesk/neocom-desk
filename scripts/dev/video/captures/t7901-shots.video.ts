import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7901-shots';
const BASELINE = process.env.SHOT_PHASE === 'before';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  1440: { width: 1440, height: 1100 },
  390: { width: 390, height: 844 },
} as const;
const WIDTHS = [1440, 390] as const;
const MIRA = 90000011;
const GROUP_ID = 't7901-group';

const HAULING = { iskPerM3: 120, includeProduct: false };
const HAULING_BOTH = { iskPerM3: 120, includeProduct: true };

const plan = (id: string, name: string, blueprintTypeID: number, buildGroupId?: string) => ({
  id,
  characterId: MIRA,
  name,
  blueprintTypeID,
  runs: 3,
  me: 10,
  te: 20,
  facility: 'npcStation',
  rigLevel: 'none',
  security: 'highsec',
  hubId: 'jita',
  materialSourcing: {},
  updatedAt: Date.now(),
  ...(buildGroupId ? { buildGroupId } : {}),
});

async function open(page: Page, width: (typeof WIDTHS)[number], path: string, hauling?: object) {
  await page.setViewportSize(SIZES[width]);
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './industry/plans', {
    active: 'mira',
    warm: false,
    settings: [
      {
        key: 'sync.industryBuildGroups',
        value: { [MIRA]: [{ id: GROUP_ID, name: 'Doctrine hulls', order: 0 }] },
      },
      ...(hauling ? [{ key: 'sync.industryHauling', value: hauling }] : []),
    ],
  });
  await putRows(page, 'buildPlans', [
    plan('t7901-solo', 'Hurricane', 24703),
    plan('t7901-a', 'Hurricane', 24703, GROUP_ID),
    plan('t7901-b', 'Rifter', 691, GROUP_ID),
  ]);
  await page.goto(path);
}

for (const width of WIDTHS) {
  const shot = (page: Page, state: string) =>
    page.screenshot({ path: `${OUT}/${state}-${width}.png`, scale: 'css' });

  const plans = async (page: Page, state: string, hauling?: object) => {
    await open(page, width, './industry/plans/t7901-solo', hauling);
    const costs = page.getByRole('heading', { name: 'Costs & revenue' });
    await costs.waitFor();
    await page.waitForTimeout(4000);
    if (width === 390) {
      const show = page.getByRole('button', { name: 'Show details' });
      if (await show.count()) await show.last().click();
      await costs.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.mouse.wheel(0, -80);
    }
    await page.waitForTimeout(700);
    await shot(page, state);
  };

  const group = async (page: Page, state: string, hauling?: object) => {
    await open(page, width, `./industry/groups/${GROUP_ID}`, hauling);
    const cost = page.getByRole('heading', { name: 'Cost of what you build' });
    if (width === 390) await page.getByRole('button', { name: 'Breakdown' }).click();
    await cost.waitFor();
    await page.waitForTimeout(4000);
    if (width === 390) await cost.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(700);
    await shot(page, state);
  };

  const settings = async (page: Page, state: string, hauling?: object) => {
    await open(page, width, './settings/industry', hauling);
    await page.getByText('Assumed TE', { exact: false }).first().waitFor();
    await page.waitForTimeout(1200);
    await shot(page, state);
  };

  test(`plan no rate ${width}`, ({ page }) => plans(page, 'plan-off'));
  test(`group no rate ${width}`, ({ page }) => group(page, 'group-off'));
  test(`settings no rate ${width}`, ({ page }) => settings(page, 'settings-off'));

  if (BASELINE) continue;

  test(`plan with rate ${width}`, ({ page }) => plans(page, 'plan-on', HAULING));
  test(`plan with product ${width}`, async ({ page }) => {
    await plans(page, 'plan-product', HAULING_BOTH);
    await page.getByRole('button', { name: 'Calculations?' }).first().click();
    const line = page.getByRole('dialog').getByRole('button', { name: /Hauling/ });
    await line.click();
    await page.waitForTimeout(600);
    await line.scrollIntoViewIfNeeded();
    await shot(page, 'breakdown');
  });
  test(`group with rate ${width}`, ({ page }) => group(page, 'group-on', HAULING_BOTH));
  test(`settings with rate ${width}`, ({ page }) => settings(page, 'settings-on', HAULING));
}
