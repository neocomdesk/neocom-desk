import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA, TOBIN } from '../world/cast';
import { worldNow } from '../world/clock';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';
import { openPersona } from '../scenes/personas/world';

test.setTimeout(300_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/calendar-skill-rows-shots';
mkdirSync(OUT, { recursive: true });

const AT = Date.parse('2026-12-23T20:40:00Z');
const HYDROMAGNETIC_PHYSICS = 11443;
const ICE_PROCESSING = 18025;
const EXHUMERS = 22551;
const MINING_PRECISION = 90727;
const DRONES = 3436;

type Step = [skillId: number, level: number, fromHours: number, toHours: number];

const QUEUES: Record<number, Step[]> = {
  [ARDEN.id]: [[DRONES, 5, -30, 70]],
  [MIRA.id]: [
    [HYDROMAGNETIC_PHYSICS, 4, -9, 5.98],
    [ICE_PROCESSING, 1, 5.98, 6.32],
    [ICE_PROCESSING, 2, 6.32, 7.9],
    [ICE_PROCESSING, 3, 7.9 - 1 / 3600, 16.8],
    [ICE_PROCESSING, 4, 16.8, 66],
  ],
  [TOBIN.id]: [
    [EXHUMERS, 4, -4, 16.3],
    [MINING_PRECISION, 4, 16.3, 44],
    [DRONES, 5, 44, 130],
  ],
};

const queueOf = (steps: Step[]) =>
  steps.map(([skill_id, finished_level, from, to], queue_position) => ({
    queue_position,
    skill_id,
    finished_level,
    start_date: new Date(worldNow() + from * HOUR_MS).toISOString(),
    finish_date: new Date(worldNow() + to * HOUR_MS).toISOString(),
    level_start_sp: 0,
    level_end_sp: 1000,
    training_start_sp: 0,
  }));

const SIZES = ['S', 'M', 'L', 'F'] as const;
const WIDTHS = [
  ['1440', { width: 1440, height: 960 }],
  ['390', { width: 390, height: 844 }],
] as const;

const layoutOf = (scope: 'all' | 'header', sizes: readonly string[] = SIZES) => ({
  key: 'overviewLayout',
  value: {
    version: 1,
    widgets: sizes.map((size, i) => ({
      id: `w${i}`,
      kind: 'comingUp',
      size,
      view: 'chart',
      scope,
    })),
  },
});

async function snapBoard(page: Page, name: string, sizes: readonly string[] = SIZES) {
  for (const [width, viewport] of WIDTHS) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(1200);
    const cards = page.getByRole('region', { name: 'Calendar' });
    for (const [i, size] of sizes.entries()) {
      const card = cards.nth(i);
      await card.scrollIntoViewIfNeeded();
      await card.screenshot({ path: `${OUT}/${name}-${size}-${width}.png`, scale: 'css' });
    }
  }
}

async function openBoard(page: Page, scope: 'all' | 'header') {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    at: AT,
    settings: [layoutOf(scope)],
    before: async (p) => {
      for (const [id, steps] of Object.entries(QUEUES)) {
        await p.route(`https://esi.evetech.net/**/characters/${id}/skillqueue**`, (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: {
              'access-control-allow-origin': '*',
              expires: new Date(worldNow() + DAY_MS).toUTCString(),
              'last-modified': new Date(worldNow() - MINUTE_MS).toUTCString(),
            },
            body: JSON.stringify(queueOf(steps)),
          })
        );
      }
    },
  });
  await page.locator('[data-lane]').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
}

for (const [name, scope] of [
  ['all', 'all'],
  ['one', 'header'],
] as const) {
  test(`calendar timeline, ${name}`, async ({ page }) => {
    await openBoard(page, scope);
    await snapBoard(page, name);
  });
}

test('calendar timeline, roster', async ({ page }) => {
  await hideSandboxNoise(page);
  await openPersona(page, 'veteran');
  await putRows(page, 'settings', [layoutOf('all', ['L'])]);
  await page.goto('./overview');
  await page.locator('[data-lane]').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  await snapBoard(page, 'roster', ['L']);
});
