import { test, expect } from './support/testBase';
import { expectNoPageOverflow } from './support/overflow';
import { mockStreamPages } from './support/streamPages';

const TABLET = 768;
const LAPTOPS = [1024, 1250];

for (const [war, table] of [
  ['amarr-minmatar', 'Closest to capture'],
  ['guristas', 'Systems in the insurgency'],
]) {
  test(`the ${war} table fits its panel on a laptop and never widens the page`, async ({
    page,
  }) => {
    await mockStreamPages(page);
    await page.goto(`./travel/faction-warfare?war=${war}`);
    const list = page.getByRole('table', { name: table });
    await page.setViewportSize({ width: TABLET, height: 800 });
    await expect(list).toBeVisible();
    await expectNoPageOverflow(page);
    for (const width of LAPTOPS) {
      await page.setViewportSize({ width, height: 800 });
      await expect
        .poll(() =>
          list.evaluate((el) => Math.max(0, el.scrollWidth - el.parentElement!.clientWidth))
        )
        .toBe(0);
      await expectNoPageOverflow(page);
    }
  });
}
