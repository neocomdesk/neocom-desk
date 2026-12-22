import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import {
  detailFor,
  mockPiSkills,
  mockPlannerColonies,
  type Colony,
} from '../../../../e2e/support/piColonies';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7750-shots';
mkdirSync(OUT, { recursive: true });

const base = { systemId: 30000142, extracts: [2267, 2267], heads: 8 };
const COLONIES: Colony[] = [
  { ...base, planetId: 40009077, type: 'barren', level: 4 },
  { ...base, planetId: 40009082, type: 'gas', level: 5 },
];

async function open(page: Page) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './planetary-industry/colonies', {
    overview: false,
    warm: false,
    before: async (p) => {
      await mockPlannerColonies(p, COLONIES);
      await mockPiSkills(p);
      await p.route('https://esi.evetech.net/characters/*/planets/*', (route) => {
        const id = Number(new URL(route.request().url()).pathname.match(/planets\/(\d+)/)![1]);
        const colony = COLONIES.find((c) => c.planetId === id)!;
        const detail = detailFor(colony, Date.now());
        (detail.pins as { pin_id: number; contents?: unknown }[]).find(
          (pin) => pin.pin_id === 1
        )!.contents = [
          { type_id: 2267, amount: 120_000 },
          { type_id: 2398, amount: 3_200 },
        ];
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(detail),
        });
      });
    },
  });
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 1100 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
  ['1024', { viewport: { width: 1024, height: 900 }, hasTouch: false }],
] as const) {
  test.describe(size, () => {
    test.use(use);
    for (const [index, tag] of ['level-4', 'level-5'].entries()) {
      test(tag, async ({ page }) => {
        await open(page);
        const triggers = page.locator('button[id$="-trigger"]');
        await expect(triggers.nth(1)).toBeVisible({ timeout: 90_000 });
        const name = index === 0 ? 'Show details for Jita I' : 'Show details for Jita IV';
        await page.getByRole('button', { name, exact: true }).click();
        const free = page.getByText(/^Free: /);
        await expect(free).toBeVisible();
        await expect(page.getByText(/is the limit/)).toBeVisible();
        await page.waitForTimeout(700);
        await free.evaluate((el) => el.closest('section')!.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `${OUT}/${tag}-${size}.png`, scale: 'css' });
        if (size === '390') {
          await page
            .getByText('Stored', { exact: true })
            .evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `${OUT}/${tag}-stored-${size}.png`, scale: 'css' });
        }
        if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
          console.log('OVERFLOW', tag, size);
      });
    }
  });
}
