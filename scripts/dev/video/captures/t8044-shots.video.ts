import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { CAST } from '../world/cast';
import { BASE_PRICE } from '../world/catalog';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? '.cache/t8044-shots';
mkdirSync(OUT, { recursive: true });
test.setTimeout(240_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

BASE_PRICE[40520] = 780_000_000;
BASE_PRICE[40519] = 420_000_000;

const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
  { name: '360', width: 360, height: 800 },
];

const settings = [
  { key: 'sync.spExtractionMonitoringEnabled', value: true },
  { key: 'sync.spFarmCharacters', value: CAST.map((pilot) => pilot.id) },
];

async function openCheck(page: Page, entry: 'menu' | 'widget') {
  if (entry === 'menu') {
    await page.getByRole('button', { name: 'More actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Skill farm' }).waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/menu-${page.viewportSize()!.width}.png`, scale: 'css' });
    await page.getByRole('menuitem', { name: 'Skill farm' }).click();
  } else {
    await page.getByRole('button', { name: 'Skill farm' }).click();
  }
  await page.getByText('Pays only if PLEX is under').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
}

for (const size of SIZES) {
  for (const [state, plexPrice] of [
    ['loses', 5_300_000],
    ['pays', 2_000_000],
  ] as const) {
    test(`characters ${state} ${size.name}`, async ({ page }) => {
      BASE_PRICE[44992] = plexPrice;
      await page.setViewportSize({ width: size.width, height: size.height });
      await hideSandboxNoise(page);
      await openWorld(page, './characters', { settings });
      await page.getByRole('button', { name: 'More actions', exact: true }).waitFor();
      await page.waitForTimeout(1500);
      if (state === 'loses')
        await page.screenshot({ path: `${OUT}/characters-${size.name}.png`, scale: 'css' });
      await openCheck(page, 'menu');
      await page.screenshot({ path: `${OUT}/${state}-${size.name}.png`, scale: 'css' });
      if (state === 'loses') {
        await page
          .getByRole('dialog')
          .getByText('Pilots', { exact: true })
          .or(page.getByRole('table', { name: 'Pilots' }))
          .first()
          .scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${OUT}/${state}-pilots-${size.name}.png`, scale: 'css' });
      }
    });
  }

  test(`table ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await hideSandboxNoise(page);
    await openWorld(page, './characters', { settings });
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/table-${size.name}.png`, scale: 'css' });
  });

  test(`overview ${size.name}`, async ({ page }) => {
    BASE_PRICE[44992] = 5_300_000;
    await page.setViewportSize({ width: size.width, height: size.height });
    await hideSandboxNoise(page);
    await openWorld(page, './overview', {
      settings,
      overview: [{ kind: 'sp', size: 'S', view: 'number' }],
    });
    await page.getByRole('button', { name: 'Skill farm' }).waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/overview-${size.name}.png`, scale: 'css' });
    await openCheck(page, 'widget');
    await page.screenshot({ path: `${OUT}/overview-modal-${size.name}.png`, scale: 'css' });
  });
}
