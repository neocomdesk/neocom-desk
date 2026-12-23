import type { Page } from '@playwright/test';
import { PHONE, test, expect } from './support/testBase';
import { openTanoo, TANOO_COLONIES } from './support/piTanoo';
import { expectNoPageOverflow } from './support/overflow';
import { CHARACTER_ID } from './support/fixtureData';

const VIEWPORTS = [
  ['phone', PHONE],
  ['desktop', { width: 1440, height: 900 }],
] as const;
const TABS = ['colonies', 'plan', 'map'] as const;
const PLANETS = `https://esi.evetech.net/characters/${CHARACTER_ID}/planets`;
const ISK_FIGURE = /\d[\d.,]*[KMB]? ISK/;

async function forgetPlanets(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('esiCache', 'readwrite');
      tx.objectStore('esiCache').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  });
}

for (const [label, viewport] of VIEWPORTS) {
  test.describe(`PI pages when something is missing (${label})`, () => {
    test.use({ viewport });

    for (const tab of TABS) {
      const path = `./planetary-industry/${tab}`;

      test(`${tab}: ESI down says so, and Retry recovers`, async ({ page }) => {
        await openTanoo(page, './settings');
        let down = true;
        await page.route(PLANETS, (route) =>
          down
            ? route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
            : route.fallback()
        );
        await forgetPlanets(page);
        await page.goto(path);
        const alert = page.getByRole('alert').filter({ hasText: "ESI didn't answer" });
        await expect(alert).toBeVisible({ timeout: 30_000 });
        await expect(page.getByText(/no colonies yet/i)).toHaveCount(0);
        await expectNoPageOverflow(page);
        down = false;
        await alert.getByRole('button', { name: 'Retry' }).click();
        await expect(alert).toHaveCount(0, { timeout: 30_000 });
      });

      test(`${tab}: a refused scope asks for one login, never "no colonies"`, async ({ page }) => {
        await openTanoo(page, './settings');
        await page.route(PLANETS, (route) =>
          route.fulfill({ status: 403, contentType: 'application/json', body: '{}' })
        );
        await forgetPlanets(page);
        await page.goto(path);
        await expect(page.getByText(/: log in again$/)).toHaveCount(1, { timeout: 30_000 });
        await expect(page.getByRole('button', { name: 'Log in', exact: true })).toHaveCount(1);
        await expect(page.getByText(/no colonies/i)).toHaveCount(0);
      });

      test(`${tab}: prices down keeps the page and drops every ISK figure`, async ({ page }) => {
        await openTanoo(page, './settings');
        await page.route('https://market.fuzzwork.co.uk/**', (route) =>
          route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
        );
        await page.goto(path);
        await expect(page.locator('p', { hasText: 'Prices unavailable right now' })).toBeVisible({
          timeout: 30_000,
        });
        await expect(
          tab === 'plan'
            ? page.getByText('Ranks by ISK, so it needs prices.', { exact: false })
            : page.getByText(/Tanoo I\b/).first()
        ).toBeAttached();
        await expect(page.getByRole('main').getByText(ISK_FIGURE)).toHaveCount(0);
        await expectNoPageOverflow(page);
      });
    }

    test('the price line offers the nearest hub, and picking it re-prices', async ({ page }) => {
      const colonies = TANOO_COLONIES.map((colony) => ({ ...colony, systemId: 30000484 }));
      await openTanoo(page, './planetary-industry/colonies', { colonies });
      await expect(page.getByText('Quick wins', { exact: true })).toBeVisible({ timeout: 20_000 });
      const line = page.getByText(/^Est\. at/);
      await line.getByRole('button', { name: /Jita/ }).click({ timeout: 20_000 });
      await expect(page.getByText('Nearest to your colonies: Hek, 34 jumps')).toBeVisible({
        timeout: 20_000,
      });
      await expectNoPageOverflow(page);
      await page.getByRole('button', { name: /^Hek/ }).click();
      await expect(line).toContainText('Hek');
    });
  });
}
