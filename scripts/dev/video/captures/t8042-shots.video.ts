import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { openWorld } from '../world/world';

test.setTimeout(240_000);
const OUT = process.env.VIDEO_OUT ?? '.cache/t8042-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
const STATES = [
  { id: 'one-character', path: './market/history' },
  { id: 'all-characters', path: './market/history?txn.chars=all' },
];

for (const size of SIZES) {
  test(`fees ${size.width}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWorld(page, './market/history', { active: 'mira' });
    for (const state of STATES) {
      await page.goto(state.path);
      await page.locator('section[aria-label] dl').first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(4_000);
      await page.screenshot({
        path: `${OUT}/${state.id}-${size.width}.png`,
        animations: 'disabled',
      });
    }
  });
}
