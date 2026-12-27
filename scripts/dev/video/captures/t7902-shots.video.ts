import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.describe.configure({ mode: 'parallel' });
test.setTimeout(300_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7902-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 1100 },
  mobile: { width: 390, height: 844 },
} as const;

const ARDEN = 90000001;
const T1_BP = 43544;
const T2_BP = 43609;

async function openPicker(page: Page, t1Copies: readonly number[], pickedShort: boolean) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './characters', {
    before: async (p) => {
      await p.route(/esi\.evetech\.net\/.*characters\/90000001\/blueprints/, (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
          body: JSON.stringify(
            t1Copies.map((runs, i) => ({
              item_id: 7902000 + i,
              location_flag: 'Hangar',
              location_id: 60003832,
              material_efficiency: 0,
              quantity: runs === -1 ? -1 : -2,
              runs,
              time_efficiency: 0,
              type_id: T1_BP,
            }))
          ),
        })
      );
    },
  });
  await putRows(page, 'buildPlans', [
    {
      id: 'shot-build',
      characterId: ARDEN,
      name: 'Mining Foreman Burst II',
      blueprintTypeID: T2_BP,
      runs: 30,
      me: 2,
      te: 4,
      facility: 'npcStation',
      security: 'high',
      hubId: 'jita',
      buildSystemId: 30001376,
      updatedAt: Date.now(),
      ...(pickedShort
        ? {
            materialSourcing: {
              [T2_BP]: { acquisitionTierOverride: { me: 2, te: 4, invented: { runs: 10 } } },
            },
          }
        : {}),
    },
  ]);
  await page.goto('./industry/plans/shot-build');
  await page
    .getByRole('button', { name: /Change tier|Find blueprint/ })
    .first()
    .click({ timeout: 90_000 });
  await page.getByRole('dialog').getByText('No decryptor').first().waitFor({ timeout: 90_000 });
}

async function shot(page: Page, state: string) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1500);
    const dialog = page.getByRole('dialog');
    await dialog.getByText('No decryptor').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${state}-rows-${name}.png`, scale: 'css' });
    await dialog.getByText('Attempt cost', { exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${state}-facts-${name}.png`, scale: 'css' });
  }
}

for (const [state, t1Copies] of [
  ['01-copies-short', [5]],
  ['02-copies-enough', [20, 20]],
  ['03-original', [-1, 20]],
  ['04-short-picked', [5]],
] as const) {
  test(state, async ({ page }) => {
    await openPicker(page, t1Copies, state === '04-short-picked');
    await shot(page, state);
  });
}
