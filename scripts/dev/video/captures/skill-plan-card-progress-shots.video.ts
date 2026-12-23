import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN } from '../world/cast';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
test.describe.configure({ mode: 'parallel' });
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/skill-plan-card-progress-shots';
mkdirSync(OUT, { recursive: true });

const WIDTHS = [
  ['1440', { width: 1440, height: 960 }],
  ['390', { width: 390, height: 844 }],
] as const;

const PLANS = {
  partial: {
    name: 'Skill queue · 2026-11-26',
    entries: [
      [3310, 5],
      [3315, 5],
      [12207, 5],
    ],
  },
  long: {
    name: 'Capital industry and logistics for the whole corporation, second attempt',
    entries: [
      [3315, 5],
      [12207, 5],
    ],
  },
  trained: { name: 'Drones', entries: [[3436, 5]] },
} as const;

for (const [width, viewport] of WIDTHS) {
  test(`skill plan card ${width}`, async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, './skills/plans', { warm: false });
    for (const [state, { name, entries }] of Object.entries(PLANS)) {
      await putRows(
        page,
        'skillPlans',
        [
          {
            id: state,
            characterId: ARDEN.id,
            name,
            entries: entries.map(([skillTypeID, targetLevel]) => ({ skillTypeID, targetLevel })),
            remapCount: 0,
            updatedAt: Date.now(),
          },
        ],
        { clear: true }
      );
      await page.goto('./skills/plans');
      const card = page.locator(`main a[href$="/skills/plans/${state}"]`);
      await card.waitFor({ timeout: 60_000 });
      await page.waitForTimeout(1000);
      console.log(state, width, await card.innerText());
      await page.screenshot({ path: `${OUT}/${state}-${width}.png`, scale: 'css' });
    }
  });
}
