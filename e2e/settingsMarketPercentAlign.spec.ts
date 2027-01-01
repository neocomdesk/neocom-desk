import { test, expect } from './support/testBase';
import { signInAndGoto } from './support/authSeed';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
];

for (const size of SIZES) {
  test(`Refining controls sit on the hint edge at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await signInAndGoto(page, './settings/industry');

    const name = 'Reprocessing yield';
    const button = page.getByRole('button', { name: new RegExp(`Edit ${name}`) });
    await expect(button).toBeVisible();
    const textX = await button.evaluate((el) => {
      const node = [...el.childNodes].find(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim()
      )!;
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().x;
    });
    const hint = button.locator('xpath=ancestor::*[.//p][1]//p').first();
    const hintBox = await hint.boundingBox();
    expect(Math.abs(textX - hintBox!.x)).toBeLessThanOrEqual(1);

    const source = page.getByRole('group', { name: 'Tax source' });
    const sourceHint = source.locator('xpath=ancestor::*[.//p][1]//p').first();
    const sourceBox = await source.boundingBox();
    const sourceHintBox = await sourceHint.boundingBox();
    expect(Math.abs(sourceBox!.x - sourceHintBox!.x)).toBeLessThanOrEqual(1);
  });
}
