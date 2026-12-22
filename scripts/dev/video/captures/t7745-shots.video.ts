import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { mockPlannerColonies, type Colony } from '../../../../e2e/support/piColonies';
import type { PiData } from '../../../../src/sde/types';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7745-shots';
mkdirSync(OUT, { recursive: true });

const pi = JSON.parse(readFileSync('public/data/pi.json', 'utf8')) as PiData;
const coolant = pi.schematics['9832']!;

const COLONIES: Colony[] = [40009077, 40009080, 40009082].map((planetId, i) => ({
  planetId,
  systemId: 30000142,
  type: ['barren', 'temperate', 'gas'][i]!,
  level: 4,
  extracts: [],
  heads: 0,
}));

const factory = (count: number) => ({
  pins: [
    {
      pin_id: 1,
      type_id: 2256,
      latitude: 0.4,
      longitude: 1.4,
      contents: [{ type_id: coolant.inputs[0]!.typeID, amount: 3200 }],
    },
    ...Array.from({ length: count }, (_, i) => ({
      pin_id: 10 + i,
      type_id: 2480,
      latitude: 0.42,
      longitude: 1.4 + i * 0.03,
      schematic_id: coolant.schematicId,
    })),
  ],
  links: [],
  routes: [],
});

async function open(page: Page, unavailable: boolean) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './planetary-industry/colonies', {
    overview: false,
    warm: false,
    before: async (p) => {
      await mockPlannerColonies(p, COLONIES);
      await p.route('https://esi.evetech.net/characters/*/planets/*', (route) => {
        const id = Number(new URL(route.request().url()).pathname.match(/planets\/(\d+)/)![1]);
        if (unavailable && id === 40009082) return route.fulfill({ status: 500, body: '{}' });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(factory(id === 40009077 ? 8 : 4)),
        });
      });
    },
  });
}

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(700);
  await page
    .getByRole('button', { name: 'Factory supply run', exact: true })
    .evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    console.log('OVERFLOW', name);
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 900 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);
    for (const unavailable of [false, true]) {
      test(unavailable ? 'missing details' : 'ready', async ({ page }) => {
        await open(page, unavailable);
        const toggle = page.getByRole('button', { name: 'Factory supply run', exact: true });
        await expect(toggle).toBeVisible({ timeout: 90_000 });
        const tag = unavailable ? 'missing' : 'ready';
        if (!unavailable) await shoot(page, `collapsed-${size}`);
        await toggle.click();
        await shoot(page, `${tag}-${size}`);
        await page.getByRole('button', { name: 'By Character and planet' }).click();
        await page
          .getByRole('button', { name: 'By Character and planet' })
          .evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${tag}-planets-${size}.png`, scale: 'css' });
      });
    }
  });
}
