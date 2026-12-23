import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { STOCK_SETTINGS } from '../scenes/b18-stock/data';
import { openWorld } from '../world/world';

test.setTimeout(180_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7741-shots';
mkdirSync(OUT, { recursive: true });

const KINDS = ['training', 'industry', 'planetary', 'structures', 'stock'] as const;

const HOUR = 3_600_000;
const PLANETS = [
  { id: 40087301, name: 'Nourvukaiken I', type: 'lava', started: -60, ends: 4 },
  { id: 40087302, name: 'Nourvukaiken II', type: 'barren', started: -90, ends: -2 },
  { id: 40087303, name: 'Nourvukaiken V', type: 'gas', started: -20, ends: 52 },
  { id: 40087304, name: 'Nourvukaiken IV', type: 'temperate', started: -30, ends: 40 },
] as const;

async function installPlanets(page: Page): Promise<void> {
  const now = Date.now();
  const iso = (hours: number) => new Date(now + hours * HOUR).toISOString();
  await page.route(/\/(characters\/\d+|universe)\/planets(\/|\?|$)/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const planet = PLANETS.find((p) => path.includes(`/planets/${p.id}`));
    const body = path.includes('/universe/')
      ? planet && { planet_id: planet.id, name: planet.name, system_id: 30001376, type_id: 11 }
      : planet
        ? {
            links: [],
            routes: [],
            pins: [
              {
                pin_id: planet.id,
                type_id: 2848,
                latitude: 0,
                longitude: 0,
                install_time: iso(planet.started),
                expiry_time: iso(planet.ends),
                extractor_details: { heads: [], product_type_id: 2267, cycle_time: 1800 },
              },
            ],
          }
        : PLANETS.map((p) => ({
            planet_id: p.id,
            planet_type: p.type,
            solar_system_id: 30001376,
            owner_id: 90000001,
            upgrade_level: 4,
            num_pins: 1,
            last_update: iso(-1),
          }));
    await route.fulfill({
      status: body ? 200 : 404,
      contentType: 'application/json',
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'x-pages',
        'x-pages': '1',
      },
      body: JSON.stringify(body ?? {}),
    });
  });
}

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  for (const widgetSize of ['S', 'M', 'L', 'F'] as const) {
    test(`smart widgets ${widgetSize} (${suffix})`, async ({ page }) => {
      await page.setViewportSize(size);
      await hideSandboxNoise(page);
      await openWorld(page, './overview', {
        before: installPlanets,
        settings: STOCK_SETTINGS,
        overview: [
          ...KINDS.map((kind) => ({ kind, size: widgetSize, view: 'smart' as const })),
          { kind: 'jumpTimers', size: 'S', view: 'number' },
        ],
      });
      await page
        .getByRole('region', { name: 'Training', exact: true })
        .waitFor({ timeout: 60_000 });
      await page.waitForTimeout(3000);
      await page.screenshot({
        path: `${OUT}/${suffix}-${widgetSize}.png`,
        fullPage: true,
        scale: 'css',
      });
      if (widgetSize !== 'M') return;
      await page.getByRole('button', { name: 'Settings for Training' }).first().click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${OUT}/menu-${suffix}.png`, scale: 'css' });
      await page.getByRole('menuitem', { name: 'View: Smart' }).click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/menu-view-${suffix}.png`, scale: 'css' });
      await page.getByRole('menuitemradio', { name: 'Table' }).click();
      await page.getByRole('button', { name: 'Settings for Training' }).first().click();
      await expect(page.getByRole('menuitem', { name: 'View: Table' })).toBeVisible();
    });
  }
}
