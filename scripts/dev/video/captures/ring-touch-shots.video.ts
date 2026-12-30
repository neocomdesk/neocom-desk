import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/ring-touch-shots';
mkdirSync(OUT, { recursive: true });

const FIT = [
  '[Omen, Pulse]',
  'Heat Sink II',
  '',
  'Medium Shield Extender II',
  '',
  'Focused Medium Pulse Laser II, Scorch M',
  'Focused Medium Pulse Laser II, Scorch M',
  'Focused Medium Pulse Laser II, Scorch M',
  'Focused Medium Pulse Laser II, Scorch M',
  'Focused Medium Pulse Laser II, Scorch M',
].join('\n');

async function openFit(page: Page, phone: boolean) {
  await hideSandboxNoise(page);
  await openWorld(page, './ships/fittings', { warm: false });
  await page
    .getByRole('button', { name: 'Import', exact: true })
    .first()
    .click({ timeout: 90_000 });
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Link or text').fill(FIT);
  await dialog
    .getByRole('button', { name: /^(Load|Open|Import)/ })
    .last()
    .click();
  if (phone) await page.getByRole('tab', { name: 'Ring' }).click();
  await page.locator('[data-ring-slot="high-0"][data-module-state]').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
}

test('desktop hover', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openFit(page, false);
  for (const slot of ['high-0', 'high-3']) {
    await page.mouse.move(1430, 890, { steps: 25 });
    await page.mouse.move(1420, 880, { steps: 5 });
    await page.waitForTimeout(900);
    await page.locator(`[data-ring-slot="${slot}"]`).hover();
    await page.getByRole('tooltip').waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/hover-${slot}-desktop.png`, scale: 'css' });
  }
});

test('desktop hover, scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openFit(page, false);
  const tile = page.locator('[data-ring-slot="high-3"]');
  await tile.evaluate((node) => window.scrollBy(0, node.getBoundingClientRect().top - 40));
  await page.waitForTimeout(900);
  await tile.hover();
  await page.getByRole('tooltip').waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/scrolled-desktop.png`, scale: 'css' });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('hold and tap', async ({ page }) => {
    await openFit(page, true);
    const tile = page.locator('[data-ring-slot="high-0"]');
    await tile.scrollIntoViewIfNeeded();
    const box = (await tile.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForTimeout(1000);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/hold-mobile.png`, scale: 'css' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await tile.tap();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/tap-mobile.png`, scale: 'css' });
  });
});
