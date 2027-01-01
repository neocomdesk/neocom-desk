import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { CAST } from '../world/cast';
import { BASE_PRICE } from '../world/catalog';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? '.cache/t8040-shots';
mkdirSync(OUT, { recursive: true });
test.setTimeout(240_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

BASE_PRICE[40520] = 1_020_000_000;
BASE_PRICE[40519] = 420_000_000;

const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
];

const settings = [
  { key: 'sync.spExtractionMonitoringEnabled', value: true },
  { key: 'sync.spExtractionThresholdSp', value: 500_000 },
  { key: 'sync.spFarmCharacters', value: CAST.map((pilot) => pilot.id) },
  { key: 'charactersVisibleColumns', value: ['name', 'wallet', 'spFarm', 'spReady'] },
  { key: 'charactersViewMode', value: 'table' },
];

for (const size of SIZES) {
  test(`characters ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await hideSandboxNoise(page);
    await openWorld(page, './characters', { settings });
    await page.getByText(/Ready extractions net/).waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/characters-${size.name}.png`, scale: 'css' });
  });

  test(`overview ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await hideSandboxNoise(page);
    await openWorld(page, './overview', {
      settings,
      overview: [{ kind: 'sp', size: 'L', view: 'table' }],
    });
    await page.getByText('Extraction value').waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/overview-${size.name}.png`, scale: 'css' });
  });
}
