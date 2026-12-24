import type { Page } from '@playwright/test';
import { test, expect } from './support/testBase';
import {
  KILLMAIL_PATH,
  mockStreamPages,
  NEARBY_KILLS_PATH,
  STREAM_PAGES,
} from './support/streamPages';

const COLD_LOAD = { timeout: 15_000 };
const LOGIN_TEXT = /\blog ?in\b/i;
const visibleOnly = { visible: true };

function loginButtons(page: Page) {
  return page.getByRole('button', { name: LOGIN_TEXT }).filter(visibleOnly);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await mockStreamPages(page);
});

for (const { name, path, shows } of STREAM_PAGES) {
  test(`${name} has no login prompt or control on air`, async ({ page }) => {
    await page.goto(`${path}&embed=1`);
    await expect(page.getByText(shows).filter(visibleOnly).first()).toBeVisible(COLD_LOAD);

    await expect(page.getByText(LOGIN_TEXT).filter(visibleOnly)).toHaveCount(0);
    await expect(loginButtons(page)).toHaveCount(0);
    await expect(page.getByRole('navigation').filter(visibleOnly)).toHaveCount(0);
    await expect(page.getByRole('tab').filter(visibleOnly)).toHaveCount(0);

    const frame = page.locator('dialog[open], [data-slide-over], #root').filter(visibleOnly).last();
    const box = (await frame.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(100);
    expect(box.y + box.height).toBeLessThanOrEqual(880);
  });
}

test('a killmail that cannot be read shows no error on air', async ({ page }) => {
  await page.route('https://esi.evetech.net/killmails/**', (route) =>
    route.fulfill({ status: 422, contentType: 'application/json', body: '{"error":"Invalid"}' })
  );
  const refused = page.waitForResponse(/\/killmails\//);
  await page.goto(`${KILLMAIL_PATH}&embed=1`);
  await refused;
  const note = page.locator('p', { hasText: /couldn.t be read/ });
  await expect(note).toBeAttached(COLD_LOAD);
  await expect(note).toBeHidden();
});

test('the kills near a killmail have their own link on air', async ({ page }) => {
  await page.goto(`${NEARBY_KILLS_PATH}&embed=1`);
  const nearby = page.getByRole('region', { name: 'Kills nearby' });
  await expect(nearby.getByRole('img', { name: /Map of Tama/ })).toBeInViewport(COLD_LOAD);
  await expect(nearby.getByText('Oren Hale')).toBeInViewport();
});

test('without the parameter the login controls stay', async ({ page }) => {
  await page.goto('./share/map');
  await expect(loginButtons(page).first()).toBeVisible(COLD_LOAD);
});
