import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';
import { perfPilots } from '../scenes/perf/roster';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7728-shots';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

async function open(page: Page) {
  await openWorld(page, './characters', { warm: false });
  await putRows(
    page,
    'characters',
    perfPilots(47).map((pilot) => ({
      characterId: pilot.id,
      name: pilot.name,
      ownerHash: pilot.ownerHash,
      addedAt: Date.now() + pilot.index,
    }))
  );
  await page.reload();
}

async function states(page: Page, prefix: string) {
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  const box = page.getByRole('searchbox', { name: 'Search Characters' });
  await shot(page, `${prefix}-open`);
  await box.fill('pilot 4');
  await shot(page, `${prefix}-filtered`);
  await box.fill('zzz');
  await shot(page, `${prefix}-no-match`);
}

test('desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await states(page, 'desktop');
});

test('phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await states(page, 'phone');
});
