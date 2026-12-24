import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7867-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

const off = { off: true, at: 1 };

async function open(page: Page, size: keyof typeof SIZES, settings: Record<string, unknown> = {}) {
  await page.setViewportSize(SIZES[size]);
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './settings/sync', {
    warm: false,
    settings: Object.entries(settings).map(([key, value]) => ({ key, value })),
  });
  await page.getByRole('checkbox', { name: 'Skill Plans' }).waitFor();
  await page.waitForTimeout(1500);
}

for (const size of ['desktop', 'mobile'] as const) {
  const shot = (page: Page, state: string) =>
    page.screenshot({ path: `${OUT}/${state}-${size}.png`, scale: 'css' });

  test(`section, warning and exceptions ${size}`, async ({ page }) => {
    await open(page, size);
    await shot(page, 'section');
    await page.getByRole('checkbox', { name: 'Fittings' }).click();
    await page.waitForTimeout(600);
    await shot(page, 'warning');
    await page.getByRole('button', { name: 'See exceptions' }).click();
    await page.waitForTimeout(900);
    await shot(page, 'exceptions');
  });

  test(`all off, waiting for login ${size}`, async ({ page }) => {
    await open(page, size, {
      'sync.__choice': { all: off },
      'sync.__choiceApplied.90000001': Object.fromEntries(
        [
          'skillPlans',
          'buildPlans',
          'productionRuns',
          'quickbar',
          'stationPins',
          'piPicks',
          'miningTax',
          'fittings',
          'netWorthSnapshots',
          'characterAccelerators',
          'notificationFeed',
          'settings',
        ].map((group) => [group, off])
      ),
    });
    await page.evaluate(async () => {
      const path = '/src/stores/authFailure.ts';
      const { useNeedsLogin } = await import(path);
      useNeedsLogin.setState({ value: [90000011] });
    });
    await page.getByText('Waiting to delete').scrollIntoViewIfNeeded();
    if (size === 'mobile') await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(500);
    await shot(page, 'waiting');
  });

  test(`log out warning ${size}`, async ({ page }) => {
    await open(page, size, { 'sync.__choice': { all: off } });
    await page.goto(page.url().replace('/settings/sync', '/settings/device'));
    await page.getByRole('button', { name: 'Log out' }).first().click();
    await page.waitForTimeout(900);
    await shot(page, 'logout');
    await page.evaluate(async () => {
      const path = '/src/stores/authFailure.ts';
      const { useNeedsLogin } = await import(path);
      useNeedsLogin.setState({ value: [90000011] });
    });
    await page.getByText('old copy').waitFor();
    await shot(page, 'logout-expired');
  });
}
