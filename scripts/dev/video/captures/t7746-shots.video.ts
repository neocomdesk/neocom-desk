import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import {
  mockPiHubPrices,
  mockPlannerColonies,
  type Colony,
} from '../../../../e2e/support/piColonies';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7746-shots';
mkdirSync(OUT, { recursive: true });

const NULLSEC = 30004759;
const COLONIES: Colony[] = [
  { planetId: 40009077, systemId: NULLSEC, type: 'barren', level: 4, extracts: [2267], heads: 8 },
  {
    planetId: 40009080,
    systemId: NULLSEC,
    type: 'temperate',
    level: 4,
    extracts: [2268],
    heads: 8,
  },
];

async function open(page: Page, settings: { key: string; value: unknown }[]) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './planetary-industry/plan#customs', {
    overview: false,
    warm: false,
    settings,
    before: async (p) => {
      await mockPlannerColonies(p, COLONIES);
      await mockPiHubPrices(p);
    },
  });
}

const list = (page: Page) => page.getByRole('list', { name: /colonies/i }).first();
const first = (page: Page) => list(page).locator(':scope > li').first();

async function shoot(page: Page, name: string) {
  await expect(list(page)).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(700);
  await page.mouse.move(0, 0);
  await list(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (overflow) console.log('OVERFLOW', name);
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 900 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);

    test('unknown, then system rate, then exception', async ({ page }) => {
      await open(page, []);
      await expect(list(page)).toBeVisible({ timeout: 90_000 });
      await shoot(page, `unknown-${size}`);
      const field = () => first(page).getByRole('textbox', { name: /Customs tax/ });
      await field().fill('10');
      await field().press('Enter');
      await field().blur();
      await shoot(page, `system-${size}`);
      await first(page).getByRole('button', { name: 'This colony only' }).click();
      await shoot(page, `colony-inherit-${size}`);
      await field().fill('5');
      await field().press('Enter');
      await field().blur();
      await expect(first(page)).toContainText("this colony's own rate");
      await shoot(page, `colony-exception-${size}`);
      await first(page).getByRole('button', { name: 'Whole system' }).click();
      await shoot(page, `system-with-exception-${size}`);
      await first(page).getByRole('button', { name: 'This colony only' }).click();
      await first(page).getByRole('button', { name: 'Use system rate' }).click();
      await expect(first(page)).toContainText('your rate for');
      await shoot(page, `cleared-${size}`);
    });
  });
}
