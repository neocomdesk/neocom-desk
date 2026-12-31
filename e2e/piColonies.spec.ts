import { CHARACTER_NAME } from './support/fixtureData';
import type { Page } from '@playwright/test';
import { PHONE, test, expect } from './support/testBase';
import { openTanoo } from './support/piTanoo';
import { expectNoPageOverflow } from './support/overflow';

const VIEWPORTS = [
  ['phone', PHONE],
  ['desktop', { width: 1440, height: 900 }],
] as const;
const COLONIES = './planetary-industry/colonies';

const row = (page: Page, planet: string) =>
  page.getByRole('button', { name: new RegExp(`^${planet}\\b`) }).first();

function savedRichness(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('neocom');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const count = open.result
            .transaction('planetRichness')
            .objectStore('planetRichness')
            .count();
          count.onsuccess = () => {
            open.result.close();
            resolve(count.result);
          };
        };
      })
  );
}

async function openColonies(page: Page, alts = false): Promise<void> {
  await openTanoo(page, COLONIES, { alts });
  await expect(page.getByRole('heading', { name: '2 colonies need you now' })).toBeVisible({
    timeout: 20_000,
  });
}

for (const [label, viewport] of VIEWPORTS) {
  test.describe(`PI Colonies (${label})`, () => {
    test.use({ viewport });

    test('groups colonies by urgency and opens one in place', async ({ page }) => {
      await openColonies(page);
      await expect
        .poll(async () => {
          const names = await page
            .getByRole('tabpanel')
            .getByRole('heading', { level: 2 })
            .allInnerTexts();
          return names.map((name) => name.replace(/\s*\d+$/, '').toLowerCase()).slice(1, 5);
        })
        .toEqual(['do now', 'quick wins', 'factory supply run', 'running']);
      await expectNoPageOverflow(page);

      const stopped = row(page, 'Tanoo I');
      await expect(stopped).toContainText('Stopped 3 h ago');
      await stopped.click();
      await expect(stopped).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('heading', { name: 'Storage and load' })).toBeVisible();
      await expect(
        page.getByRole('checkbox', { name: /Restart the Aqueous Liquids extractor/ })
      ).toBeVisible();
      if (label === 'phone') {
        for (const control of [
          stopped,
          page.getByRole('link', { name: 'How is it made?' }),
          page.getByRole('button', { name: /^More actions for Tanoo I/ }),
        ]) {
          expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(36);
        }
      }
      await expectNoPageOverflow(page);
    });

    test('shows the alts by pilot, on the page', async ({ page }) => {
      await openColonies(page, true);
      await page.getByRole('button', { name: CHARACTER_NAME }).click();
      await page.getByRole('menuitemradio', { name: /^All characters/ }).click();
      await expect(
        page.getByRole('heading', { name: '2 colonies need you now, and 2 on 2 alts' })
      ).toBeVisible();
      await expect(row(page, 'Sasta II')).toContainText('Orsa Tellemar');
      await expectNoPageOverflow(page);
    });

    test('keeps what is rich on a planet, set from the colony menu', async ({ page }) => {
      await openColonies(page);
      const openPanel = async () => {
        await row(page, 'Tanoo I').click();
        await page.getByRole('button', { name: /^More actions for Tanoo I/ }).click();
        await page.getByRole('menuitem', { name: 'Set what is rich here' }).click();
        return page.getByRole('dialog', { name: 'What is rich on Tanoo I?' });
      };
      const panel = await openPanel();
      const pick = panel.locator('button[aria-pressed]').first();
      await pick.click();
      await expect(pick).toHaveAttribute('aria-pressed', 'true');
      await expectNoPageOverflow(page);
      await expect.poll(() => savedRichness(page)).toBe(1);
      await page.reload();
      await expect(row(page, 'Tanoo I')).toBeVisible({ timeout: 20_000 });
      await expect((await openPanel()).locator('button[aria-pressed="true"]')).toHaveCount(1);
    });
  });
}

test('PI Colonies: old Advisor and Map planet links land here', async ({ page }) => {
  await openColonies(page);
  for (const old of ['advisor', 'map?planet=40000002']) {
    await page.goto(`./planetary-industry/${old}`);
    await expect(page).toHaveURL(/\/planetary-industry\/colonies/, { timeout: 20_000 });
    await expect(row(page, 'Tanoo I')).toBeVisible({ timeout: 20_000 });
  }
});

test('PI Colonies: no colonies points at Plan', async ({ page }) => {
  await openTanoo(page, COLONIES, { colonies: [] });
  await expect(page.getByText('No colonies yet').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('main').getByRole('link', { name: /build/i }).first().click();
  await expect(page).toHaveURL(/\/planetary-industry\/plan/);
});
