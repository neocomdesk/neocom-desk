import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(120_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/import-copies-shots';
mkdirSync(OUT, { recursive: true });

const row = (name: string, group: string) => `${name}\t\t${group}\t\t\t0.01 m3\t`;
const times = (count: number, line: string) => Array.from({ length: count }, () => line);
const PASTE = [
  ...times(5, row('Cryonic Target Painter Blueprint', 'Target Painter Blueprint')),
  ...times(4, row('Federation Navy 10MN Afterburner Blueprint', 'Propulsion Module Blueprint')),
  ...times(19, row('Republic Fleet Target Painter Blueprint', 'Target Painter Blueprint')),
].join('\n');

test.describe.configure({ mode: 'parallel' });

for (const width of [1440, 390]) {
  test(`import ${width}`, async ({ page }) => {
    await openWorld(page, './industry/plans', { active: 'mira', warm: true });
    await hideSandboxNoise(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.getByRole('button', { name: 'Paste a list of items' }).click();
    await page.getByLabel('Fit, inventory or item list').fill(PASTE);
    const create = page.getByRole('button', { name: 'Create 3 plans' });
    await expect(create).toBeVisible();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/dialog-${width}.png` });
    await create.click();
    await page.waitForURL(/industry\/groups\//);
    await page.getByRole('heading', { name: /needs/i }).first().waitFor();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/group-${width}.png` });
  });
}
