import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, STATIONS } from '../world/cast';
import { blueprints } from '../world/industry';
import { UNTRADED_TYPES } from '../world/market';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7986-shots';
mkdirSync(OUT, { recursive: true });

const METHANOFULLERENE_FORMULA = 46157;
UNTRADED_TYPES.add(582);
const COPIES: readonly (readonly [number, number])[] = [
  [691, 10],
  [24703, 4],
  [17479, 5],
  [683, 3],
];

async function open(page: Page): Promise<void> {
  await openWorld(page, './industry/opportunities', {
    warm: false,
    before: async (target) => {
      await target.route(`**/characters/${ARDEN.id}/blueprints**`, (route) =>
        route.fulfill({
          json: [
            ...blueprints(ARDEN.id),
            ...COPIES.map(([typeId, runs], index) => ({
              item_id: 3_999_999_000 + index,
              type_id: typeId,
              runs,
              material_efficiency: 10,
              time_efficiency: 20,
              quantity: -2,
              location_id: STATIONS.tunttaras,
              location_flag: 'Hangar',
            })),
            {
              item_id: 3_999_999_999,
              type_id: METHANOFULLERENE_FORMULA,
              runs: -1,
              material_efficiency: 0,
              time_efficiency: 0,
              quantity: -1,
              location_id: STATIONS.tunttaras,
              location_flag: 'Hangar',
            },
          ],
        })
      );
    },
  });
  await hideSandboxNoise(page);
  await page
    .getByRole('list', { name: /opportunit/i })
    .or(page.getByRole('table').first())
    .first()
    .waitFor();
  await page.waitForTimeout(5000);
  await page
    .getByRole('button', { name: 'Dismiss' })
    .first()
    .click({ timeout: 5000 })
    .catch(() => {});
  await page.waitForTimeout(500);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
}

async function showRanked(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Columns' }).last().scrollIntoViewIfNeeded();
  await page
    .getByRole('button', { name: 'Columns' })
    .last()
    .evaluate((el) => el.closest('section')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(500);
}

test('desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await showRanked(page);
  await shot(page, 'desktop-default');
  await page.getByRole('button', { name: 'Columns' }).last().click();
  const item = page.getByRole('menuitemcheckbox', { name: 'Profit, all runs' });
  if ((await item.count()) === 0) return;
  await item.click();
  await shot(page, 'desktop-menu');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await showRanked(page);
  await shot(page, 'desktop-ticked');
  await page.getByRole('button', { name: /^Profit, all runs/ }).click();
  await page.waitForTimeout(700);
  await shot(page, 'desktop-sorted');
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.waitForTimeout(700);
  await showRanked(page);
  await shot(page, 'narrow-sorted');
});

test('phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const sortBy = page.getByRole('button', { name: /^Sort by ISK/ }).last();
  await sortBy.evaluate((el) => el.closest('section')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(500);
  await shot(page, 'phone-default');
  await sortBy.click();
  await page.waitForTimeout(500);
  await shot(page, 'phone-menu');
  const item = page.getByRole('menuitem', { name: 'Profit, all runs' });
  if ((await item.count()) === 0) return;
  await item.click();
  await page.waitForTimeout(700);
  await shot(page, 'phone-sorted');
  const reaction = page.getByRole('button', { name: /Methanofullerene|Fullerene/ }).first();
  await reaction.evaluate((el) => el.closest('li')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  await shot(page, 'phone-reaction');
});
