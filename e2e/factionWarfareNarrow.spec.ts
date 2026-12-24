import { test, expect } from './support/testBase';
import { mockStreamPages } from './support/streamPages';

const WIDTHS = [768, 1024, 1280];

for (const [war, table] of [
  ['amarr-minmatar', 'Closest to capture'],
  ['guristas', 'Systems in the insurgency'],
]) {
  test(`the ${war} table fits its panel at every desktop width`, async ({ page }) => {
    await mockStreamPages(page);
    await page.goto(`./travel/faction-warfare?war=${war}`);
    const list = page.getByRole('table', { name: table });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await expect(list).toBeVisible();
      await expect
        .poll(() =>
          list.evaluate((el) => ({
            table: Math.max(0, el.scrollWidth - el.parentElement!.clientWidth),
            page: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          }))
        )
        .toEqual({ table: 0, page: 0 });
    }
  });
}
