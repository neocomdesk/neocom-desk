import type { Page } from '@playwright/test';
import { test, expect } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { CHARACTER_ID } from './support/fixtureData';
import { expectNoPageOverflow } from './support/overflow';

function makeTransactions(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    transaction_id: 5001 + i,
    date: new Date(Date.UTC(2026, 8, 20, 12) - i * 3_600_000).toISOString(),
    location_id: 60003760,
    type_id: 34,
    unit_price: 5.68 + i,
    quantity: 3_400_000 - i,
    client_id: 90000002,
    is_buy: i % 3 === 0,
    journal_ref_id: 7001 + i,
  }));
}

async function mockTransactions(page: Page, count = 1) {
  const body = JSON.stringify(makeTransactions(count));
  await page.route(
    (url) => url.pathname === `/characters/${CHARACTER_ID}/wallet/transactions`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'X-Pages': '1' },
        body,
      })
  );
}

for (const width of [360, 390, 414]) {
  for (const count of [30, 200]) {
    test(`each trade is a card inside a ${width}px screen with ${count} rows`, async ({ page }) => {
      await mockTransactions(page, count);
      await page.setViewportSize({ width, height: 844 });
      await signInAndGoto(page);
      await page.goto('./market/history');
      const row = page
        .getByRole('table', { name: 'Transactions' })
        .locator('tbody tr[data-row-key]')
        .first();
      await expect(row).toBeVisible({ timeout: 15_000 });
      for (const column of ['Date', 'Item', 'Qty', 'Unit price', 'Total']) {
        const cell = row.locator(`td[data-label="${column}"]`);
        await expect(cell).toBeVisible();
        const box = (await cell.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await expect(row.locator('td[data-label="Side"]')).toBeHidden();
      await expectNoPageOverflow(page);
    });
  }
}
