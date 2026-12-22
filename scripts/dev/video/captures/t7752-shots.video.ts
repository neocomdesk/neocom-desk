import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7752-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const ORDERS = [
  { name: 'sell', item: /Drake/, label: /Region traded at or above/ },
  { name: 'buy', item: /Tritanium/, label: /Region traded at or below/ },
];

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });
    for (const order of ORDERS) {
      test(`order detail ${order.name} ${size}`, async ({ page }) => {
        await hideSandboxNoise(page);
        await openWorld(page, './market/orders');
        await page.locator('main').waitFor({ timeout: 90_000 });
        await page.waitForTimeout(8_000);
        await page.getByRole('button', { name: /^All \(/ }).click();
        await page.getByText(order.item).first().click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: /The numbers/ }).click();
        const label = dialog.getByText(order.label);
        await label.waitFor({ timeout: 30_000 });
        await label.scrollIntoViewIfNeeded();
        await page.waitForTimeout(1_000);
        await page.screenshot({ path: `${OUT}/${order.name}-${size}.png`, scale: 'css' });
        const help = dialog.getByRole('button', { name: order.label });
        if (hasTouch) await help.tap();
        else await help.hover();
        await page.getByRole('tooltip').first().waitFor({ timeout: 10_000 });
        await page.waitForTimeout(1_000);
        await page.screenshot({ path: `${OUT}/${order.name}-help-${size}.png`, scale: 'css' });
      });
    }
  });
}
