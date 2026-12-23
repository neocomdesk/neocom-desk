import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/rail-pilot-corp-shots';
mkdirSync(OUT, { recursive: true });

async function open(page: Page, width: number, height: number) {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.setViewportSize({ width, height });
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: false,
    settings: [{ key: 'sync.navColors', value: { '/market': 'teal', '/skills': 'violet', '/corp/wallet': 'teal' } }],
    before: async (p) => {
      await p.route(/esi\.evetech\.net\/.*\/characters\/\d+\/roles/, (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ roles: ['Director'] }),
        })
      );
    },
  });
  await page.waitForTimeout(7000);
}

async function shot(page: Page, name: string) {
  await page.mouse.move(800, 400);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

async function desktop(page: Page, width: number, height: number, suffix: string) {
  await open(page, width, height);
  const sides = page.getByRole('group', { name: 'Rail pages' });
  const rail = page.getByRole('navigation', { name: 'Main navigation' });
  await shot(page, `pilot-${suffix}`);
  await rail.getByRole('button', { name: 'Customize' }).click();
  await shot(page, `pilot-customize-${suffix}`);
  await sides.getByRole('button', { name: /^Corp/ }).click();
  await page.getByRole('button', { name: 'Show SRP in navigation' }).click();
  await shot(page, `corp-customize-${suffix}`);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await shot(page, `corp-${suffix}`);
}

test('rail 1440', ({ page }) => desktop(page, 1440, 900, '1440'));
test('rail 1024', ({ page }) => desktop(page, 1024, 768, '1024'));

test('more sheet phone', async ({ page }) => {
  await open(page, 390, 844);
  await page.getByRole('button', { name: /^More/ }).last().click();
  await shot(page, 'more-390');
});
