import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? '.cache/t8044-menu-shots';
mkdirSync(OUT, { recursive: true });
test.setTimeout(240_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
  { name: '360', width: 360, height: 800 },
];

const shoot = (page: Page, name: string) =>
  page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });

for (const size of SIZES) {
  test(`characters ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await hideSandboxNoise(page);
    await openWorld(page, './characters');
    await expect(page.getByRole('button', { name: 'New group' })).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(2000);
    await shoot(page, `characters-${size.name}`);
    const more = page.getByRole('button', { name: 'More actions', exact: true });
    if ((await more.count()) === 0) return;
    await more.first().click();
    await expect(page.getByRole('menuitem', { name: 'Skill farm' })).toBeVisible();
    await page.waitForTimeout(600);
    await shoot(page, `menu-${size.name}`);
    await page.getByRole('menuitem', { name: 'Skill farm' }).click();
    await expect(page.getByRole('dialog', { name: 'Skill farm' })).toBeVisible();
    await page.waitForTimeout(2000);
    await shoot(page, `dialog-${size.name}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await page.waitForTimeout(1500);
    await shoot(page, `table-${size.name}`);
  });

  test(`overview ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await hideSandboxNoise(page);
    await openWorld(page, './overview', {
      settings: [{ key: 'sync.spExtractionMonitoringEnabled', value: true }],
      overview: [{ kind: 'sp', size: 'S', view: 'number' }],
    });
    await expect(
      page.getByRole('button', { name: /Skill farm|Is farming worth it\?/ })
    ).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await shoot(page, `overview-${size.name}`);
  });
}
