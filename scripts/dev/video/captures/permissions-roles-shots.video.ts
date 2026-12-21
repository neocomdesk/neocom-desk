import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/permissions-roles-shots';
mkdirSync(OUT, { recursive: true });

const ROLES = [
  'Director',
  'Personnel_Manager',
  'Accountant',
  'Security_Officer',
  'Factory_Manager',
  'Station_Manager',
  'Auditor',
  'Hangar_Take_1',
  'Hangar_Take_2',
  'Hangar_Take_3',
  'Hangar_Query_1',
  'Hangar_Query_2',
  'Account_Take_1',
  'Account_Take_2',
  'Container_Take_1',
  'Rent_Office',
  'Trader',
  'Contract_Manager',
  'Fitting_Manager',
  'Project_Manager',
];

for (const [name, width, height] of [
  ['desktop', 1440, 1400],
  ['mobile', 390, 844],
] as const) {
  test(`permissions roles: ${name}`, async ({ page }) => {
    await hideSandboxNoise(page);
    await page.setViewportSize({ width, height });
    await openWorld(page, './settings/permissions', {
      before: async (p) => {
        await p.route(/esi\.evetech\.net\/characters\/\d+\/roles/, (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': '*' },
            body: JSON.stringify({ roles: ROLES }),
          })
        );
      },
    });
    if (width < 600) {
      await page.getByRole('button', { name: /^Granted \(\d+\)$/ }).click({ timeout: 40_000 });
    }
    await page
      .getByText(/Roles: Director/)
      .first()
      .waitFor({ timeout: 40_000 });
    const fullPage = width >= 600;
    const roles = page.getByText(/Roles: Director/).first();
    await page.waitForTimeout(800);
    await roles.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/permissions-roles-${name}-collapsed.png`, fullPage });
    await page.getByRole('button', { name: /and \d+ more/ }).click();
    await page.waitForTimeout(500);
    await roles.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/permissions-roles-${name}-expanded.png`, fullPage });
  });
}
