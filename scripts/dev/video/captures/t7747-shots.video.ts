import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7747-shots';
mkdirSync(OUT, { recursive: true });

const HEAVY = [
  '[Drake, Missile test]',
  '',
  ...Array<string>(6).fill('Heavy Missile Launcher II, Scourge Fury Heavy Missile'),
].join('\n');

const MIXED = [
  '[Tempest, Mixed test]',
  '',
  ...Array<string>(6).fill('1400mm Howitzer Artillery II, Tremor L'),
  ...Array<string>(2).fill('Rocket Launcher II, Nova Rage Rocket'),
].join('\n');

async function openFit(page: Page, fit: string, mobile: boolean) {
  await openWorld(page, './ships/fittings', { warm: false });
  await page.getByRole('button', { name: 'Import', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Link or text').fill(fit);
  await dialog
    .getByRole('button', { name: /^(Load|Open|Import)/ })
    .last()
    .click();
  if (mobile) {
    await page.getByRole('tab', { name: 'Stats' }).click();
    await page.getByRole('button', { name: 'Applied DPS', exact: true }).click();
  }
  const toggle = page.getByRole('button', { name: /Why missile damage changes/ });
  await toggle.waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  return toggle;
}

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  const shot = async (page: Page, name: string) => {
    await page.getByRole('button', { name: /Why missile damage changes/ }).evaluate((el) => {
      el.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
  };
  const pickTarget = async (page: Page, name: RegExp) => {
    await page
      .getByRole('combobox', { name: /Target/ })
      .first()
      .click();
    await page.getByRole('option', { name }).click();
    await page.waitForTimeout(1000);
  };

  test(`launcher explanation (${suffix})`, async ({ page }) => {
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    const toggle = await openFit(page, HEAVY, suffix === 'mobile');
    await shot(page, 'closed');
    await toggle.click();
    await shot(page, 'cruiser');
    await pickTarget(page, /frigate/i);
    await shot(page, 'frigate');
    await pickTarget(page, /battleship/i);
    await shot(page, 'battleship');
  });

  test(`mixed fit out of range (${suffix})`, async ({ page }) => {
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    const toggle = await openFit(page, MIXED, suffix === 'mobile');
    await toggle.click();
    await pickTarget(page, /battleship/i);
    await shot(page, 'mixed');
  });
}
