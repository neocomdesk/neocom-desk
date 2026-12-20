import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7624-shots';
mkdirSync(OUT, { recursive: true });

const BADIVEFI = 30003888;
const IPREF = 30003861;
const AINSAN = 30003895;
const STRUCTURE = 1_035_466_617_946;

const SIZES = {
  desktop: { width: 1440, height: 1100 },
  mobile: { width: 390, height: 844 },
} as const;

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const manufacturing = (system: number, value: number) => ({
  solar_system_id: system,
  cost_indices: [{ activity: 'manufacturing', cost_index: value }],
});

async function open(page: Page, withIpref: boolean) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './characters', {
    before: async (p) => {
      await p.route(/esi\.evetech\.net\/(.*\/)?industry\/systems/, (route) =>
        json(route, [
          manufacturing(BADIVEFI, 0.0204),
          manufacturing(AINSAN, 0.012),
          ...(withIpref ? [manufacturing(IPREF, 0.0077)] : []),
        ])
      );
      await p.route(/esi\.evetech\.net\/(.*\/)?industry\/facilities/, (route) =>
        json(
          route,
          [BADIVEFI, IPREF].map((system, i) => ({
            facility_id: 60000000 + i,
            owner_id: 1000035,
            region_id: 10000049,
            solar_system_id: system,
            type_id: 1529,
          }))
        )
      );
      await p.route(/esi\.evetech\.net\/(.*\/)?universe\/structures\/\d+/, (route) =>
        json(route, {
          name: 'Ainsan - Kessil Fabrication Yard',
          solar_system_id: AINSAN,
          type_id: 35825,
          owner_id: 98000001,
        })
      );
      await p.route(/data\.neocomdesk\.com\/cost-indices\//, (route) =>
        json(route, {
          systemId: BADIVEFI,
          lastSyncedAt: Date.now(),
          dates: Array.from({ length: 14 }, (_, i) =>
            new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10)
          ),
          activities: {
            manufacturing: Array.from({ length: 14 }, (_, i) => 0.018 + i * 0.0002),
          },
        })
      );
    },
  });
  await putRows(page, 'industryJobHistory', [
    {
      characterId: 90000001,
      fetchedAt: Date.now(),
      jobs: [
        {
          job_id: 1,
          activity_id: 1,
          blueprint_type_id: 692,
          facility_id: STRUCTURE,
          station_id: STRUCTURE,
          runs: 1,
          start_date: new Date(Date.now() - 5 * 86_400_000).toISOString(),
          end_date: new Date(Date.now() - 4 * 86_400_000).toISOString(),
          status: 'delivered',
        },
      ],
    },
  ]);
  await putRows(page, 'buildPlans', [
    {
      id: 'shot-nearby',
      characterId: 90000001,
      name: 'Hobgoblin I',
      blueprintTypeID: 2455,
      runs: 100,
      me: 10,
      te: 20,
      facility: 'npcStation',
      security: 'high',
      hubId: 'amarr',
      buildSystemId: BADIVEFI,
      buildSystemName: 'Badivefi',
      updatedAt: Date.now(),
    },
  ]);
  await page.goto('./industry/plans/shot-nearby');
}

async function shot(page: Page, state: string, open?: () => Promise<void>) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1500);
    await open?.();
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
    if (open) await page.keyboard.press('Escape');
  }
  await page.setViewportSize(SIZES.desktop);
}

const line = (page: Page) => page.getByRole('button', { name: 'Build there' }).first();

async function reveal(page: Page) {
  const dismiss = page.getByRole('button', { name: 'Dismiss' });
  if (await dismiss.isVisible()) await dismiss.click();
  const details = page.getByRole('button', { name: 'Show details' });
  if (await details.isVisible()) await details.click();
  await line(page).scrollIntoViewIfNeeded();
}

test('structure is the cheapest nearby', async ({ page }) => {
  await open(page, false);
  await line(page).waitFor({ timeout: 90_000 });
  await shot(page, '01-line', () => reveal(page));
  await shot(page, '02-tooltip', async () => {
    await reveal(page);
    await page.mouse.move(0, 0);
    await page
      .getByRole('img', { name: /Facility tax not known/ })
      .first()
      .hover();
    await page.getByRole('tooltip').first().waitFor({ state: 'attached', timeout: 10_000 });
    await page.waitForTimeout(600);
  });
  await page.setViewportSize(SIZES.desktop);
  await line(page).click();
  await page.waitForTimeout(3000);
  await shot(page, '04-after-build-there', () =>
    page.getByText('Trade hub').first().scrollIntoViewIfNeeded()
  );
});

test('list with an NPC row above the structure row', async ({ page }) => {
  await open(page, true);
  await line(page).waitFor({ timeout: 90_000 });
  await shot(page, '03-list', async () => {
    await reveal(page);
    const trigger = page.getByRole('button', { name: /Cost index trend for/ }).first();
    if (!(await trigger.isVisible()))
      await page.getByRole('button', { name: /^Total job cost/ }).click();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await page.getByRole('list', { name: 'Cheaper systems nearby' }).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(600);
  });
});
