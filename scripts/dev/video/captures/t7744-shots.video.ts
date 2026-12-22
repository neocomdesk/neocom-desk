import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(400_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7744-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

const RIFTER_BP = 691;
const RIFTER = 587;
const TRITANIUM = 34;

async function open(page: Page, missing: number | null) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './characters', {
    before: async (p) => {
      await p.route('https://market.fuzzwork.co.uk/**', async (route) => {
        const types = new URL(route.request().url()).searchParams.get('types')?.split(',') ?? [];
        const side = (price: number) => ({
          weightedAverage: price,
          max: price,
          min: price,
          stddev: 0,
          median: price,
          volume: 1_000_000,
          orderCount: 10,
          percentile: price,
        });
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify(
            Object.fromEntries(
              types
                .filter((id) => Number(id) !== missing)
                .map((id) => {
                  const price = Number(id) === RIFTER ? 420_000 : 6;
                  return [id, { buy: side(price * 0.95), sell: side(price) }];
                })
            )
          ),
        });
      });
    },
  });
  await putRows(page, 'buildPlans', [
    {
      id: 'shot-listing',
      characterId: 90000001,
      name: 'Rifter',
      blueprintTypeID: RIFTER_BP,
      runs: 10,
      me: 10,
      te: 20,
      facility: 'npcStation',
      security: 'high',
      hubId: 'jita',
      buildSystemId: 30001376,
      updatedAt: Date.now(),
    },
  ]);
  await page.goto('./industry/plans/shot-listing');
  const trigger = page.getByRole('button', { name: 'Calculations?' });
  await trigger.waitFor({ timeout: 90_000 });
  await page.waitForTimeout(6000);
  const dismiss = page.getByRole('button', { name: 'Dismiss' });
  if (await dismiss.isVisible()) await dismiss.click();
}

async function shots(page: Page, state: string, target: string, expected: RegExp) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.getByRole('button', { name: 'About Break-even' }).click();
    const dialog = page.getByRole('dialog');
    const field = dialog.getByRole('textbox', { name: /Target margin/ });
    await field.fill(target);
    await dialog.getByText(expected).first().waitFor({ timeout: 10_000 });
    await dialog.getByRole('button', { name: /Copy price/ }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize(SIZES.desktop);
}

test.use({ viewport: SIZES.desktop });

test('valid, invalid, unreachable', async ({ page }) => {
  await open(page, null);
  await shots(page, '01-valid', '10', /above the Jita price/);
  await shots(page, '02-invalid', '150', /Enter a number/);
  await shots(page, '03-unreachable', '99', /Fees are too high/);
});

test('receipt', async ({ page }) => {
  await open(page, null);
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.getByRole('button', { name: 'Calculations?' }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/00-receipt-${name}.png`, scale: 'css' });
    const row = page.getByRole('dialog').getByRole('button', { name: /Total job cost/ });
    await row.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/00-receipt-open-${name}.png`, scale: 'css' });
    await row.click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Material cost/ })
      .click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/00-receipt-materials-${name}.png`, scale: 'css' });
    await page.keyboard.press('Escape');
  }
});

test('no hub price', async ({ page }) => {
  await open(page, RIFTER);
  await shots(page, '04-no-hub', '10', /No Jita price/);
});

test('missing costs', async ({ page }) => {
  await open(page, TRITANIUM);
  await shots(page, '05-missing-costs', '10', /Some costs have no price/);
});
