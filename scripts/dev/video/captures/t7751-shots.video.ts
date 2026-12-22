import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mockPlannerColonies, type Colony } from '../../../../e2e/support/piColonies';
import { CHARACTER_ID } from '../../../../e2e/support/fixtureData';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import type { PiData } from '../../../../src/sde/types';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7751-shots';
mkdirSync(OUT, { recursive: true });

const HOUR = 3_600_000;
const PI = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;
const LAUNCHPAD = Number(
  Object.entries(PI.infrastructure.pinKindByTypeId).find(([, k]) => k === 'launchpad')![0]
);

const BUSY = 40009077;
const QUIET = 40009080;
const STALE = 40009082;
const COLONIES: Colony[] = [BUSY, QUIET, STALE].map((planetId, i) => ({
  planetId,
  systemId: 30000142,
  type: ['barren', 'temperate', 'gas'][i],
  level: 4,
  extracts: [2267],
  heads: 8,
}));

function detail(planetId: number, now: number) {
  const busy = planetId === BUSY;
  const route = (source: number, destination: number, type: number, quantity: number) => ({
    route_id: source * 1000 + destination,
    source_pin_id: source,
    destination_pin_id: destination,
    content_type_id: type,
    quantity,
  });
  const factory = (pin_id: number, schematic_id: number) => ({
    pin_id,
    type_id: 2469,
    latitude: 0.42,
    longitude: 1.4 + pin_id / 1000,
    schematic_id,
  });
  const pins = [
    {
      pin_id: 1,
      type_id: LAUNCHPAD,
      latitude: 0.4,
      longitude: 1.4,
      contents: busy
        ? [
            { type_id: 3689, amount: 12800 },
            { type_id: 2268, amount: 30000 },
          ]
        : [],
    },
    {
      pin_id: 100,
      type_id: 2848,
      latitude: 0.3,
      longitude: 1.1,
      install_time: new Date(now - 20 * HOUR).toISOString(),
      expiry_time: new Date(now + 52 * HOUR).toISOString(),
      extractor_details: {
        heads: [{ head_id: 0, latitude: 0.3, longitude: 1.1 }],
        product_type_id: 2267,
        qty_per_cycle: busy ? 6000 : 100,
        cycle_time: 1800,
      },
    },
    ...(busy ? [factory(200, 126), factory(201, 126), factory(202, 121)] : []),
  ];
  const routes = [
    route(100, 1, 2267, 20000),
    ...(busy
      ? [
          route(1, 200, 2267, 3000),
          route(200, 1, 2398, 20),
          route(1, 201, 2267, 3000),
          route(201, 1, 2398, 20),
          route(1, 202, 2268, 3000),
          route(202, 1, 3645, 20),
        ]
      : []),
  ];
  const links = pins
    .slice(1)
    .map((p) => ({ source_pin_id: 1, destination_pin_id: p.pin_id, link_level: 0 }));
  return { pins, links, routes };
}

async function install(page: Page) {
  await mockPlannerColonies(page, COLONIES);
  const now = Date.now();
  await page.route(`https://esi.evetech.net/characters/${CHARACTER_ID}/planets**`, (r) => {
    const match = new URL(r.request().url()).pathname.match(/\/planets\/(\d+)\/?$/);
    const body = match
      ? detail(Number(match[1]), now)
      : COLONIES.map((c) => ({
          solar_system_id: c.systemId,
          planet_id: c.planetId,
          planet_type: c.type,
          owner_id: CHARACTER_ID,
          last_update: new Date(now - (c.planetId === STALE ? 20 * 24 : 52) * HOUR).toISOString(),
          upgrade_level: c.level,
          num_pins: 4,
        }));
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 1000 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);
    test('map', async ({ page }) => {
      await hideSandboxNoise(page);
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await openWorld(page, './planetary-industry/map', {
        overview: false,
        warm: false,
        before: install,
      });
      await expect(page.getByTestId('pi-map-made').first()).toBeVisible({ timeout: 90_000 });
      await page.waitForTimeout(4000);
      console.log('MARKS', size, await page.getByTestId('pi-map-made').count());
      await page.screenshot({ path: `${OUT}/map-${size}.png`, scale: 'css', fullPage: true });
      const tile = page.locator('[data-map-key="p:2398"]').first();
      if (size === '1440') {
        await tile.hover();
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/map-hover-${size}.png`, scale: 'css' });
      }
      await tile.click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/map-traced-${size}.png`, scale: 'css' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (overflow) console.log('OVERFLOW', size);
    });
  });
}
