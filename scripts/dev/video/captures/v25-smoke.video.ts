import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openPiRemake } from '../scenes/v25-pi-remake/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v25-smoke';
mkdirSync(OUT, { recursive: true });
test.use({ viewport: { width: 1440, height: 960 } });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

test('V25 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openPiRemake(page, './planetary-industry?scope=all');
  await shot(page, '01-colonies', 9000);
  await page.goto('./planetary-industry/plan?scope=all');
  await shot(page, '02-plan-improve', 6000);
  await page.getByRole('button', { name: 'Best to build' }).click();
  await shot(page, '02b-plan-best', 4000);
  await page.goto('./planetary-industry/plan?scope=all&goals=9832:200,44:100');
  await page.getByRole('button', { name: 'Make a product' }).click();
  await shot(page, '02c-plan-product', 4000);
  await page.goto('./planetary-industry/map');
  await shot(page, '03-map', 5000);
});
