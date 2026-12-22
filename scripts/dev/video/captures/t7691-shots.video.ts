import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7691-shots';
mkdirSync(OUT, { recursive: true });

const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];

async function open(page: Page, path: string, locale: string): Promise<void> {
  await page.addInitScript((code) => localStorage.setItem('neocom.language', code), locale);
  await openWorld(page, path, { warm: false });
  await page.getByRole('tablist').first().waitFor();
  await hideSandboxNoise(page);
  await page.waitForTimeout(2500);
}

async function move(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.getByRole('tablist').first().waitFor();
  await page.waitForTimeout(2500);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

async function shotMenu(page: Page, name: string): Promise<void> {
  const trigger = page.locator('.tab-scroller + div button').first();
  if ((await trigger.count()) === 0) return;
  await trigger.click();
  await page.getByRole('menu').waitFor();
  await page.waitForTimeout(500);
  await shot(page, name);
  await page.keyboard.press('Escape');
}

for (const locale of LOCALES) {
  test.describe(locale, () => {
    test.describe('phone', () => {
      test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

      test(`phone ${locale}`, async ({ page }) => {
        await open(page, './market/hauling', locale);
        await shot(page, `${locale}-market-390`);
        await shotMenu(page, `${locale}-market-menu-390`);
        await move(page, './industry/opportunities');
        await shot(page, `${locale}-industry-390`);
        await shotMenu(page, `${locale}-industry-menu-390`);
      });
    });

    test(`desktop ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, './market/browser', locale);
      await shot(page, `${locale}-market-1440`);
      await move(page, './industry/plans');
      await shot(page, `${locale}-industry-1440`);
    });
  });
}

for (const locale of ['de', 'ru', 'ja']) {
  for (const width of [320, 1024]) {
    test.describe(`${locale} ${width}`, () => {
      test.use({ hasTouch: true, viewport: { width, height: 800 } });

      test(`edge ${locale} ${width}`, async ({ page }) => {
        await open(page, './market/hauling', locale);
        await shot(page, `${locale}-market-${width}`);
        await move(page, './industry/opportunities');
        await page
          .getByRole('tablist')
          .last()
          .evaluate((strip) => strip.scrollIntoView({ block: 'center' }));
        await shot(page, `${locale}-industry-${width}`);
      });
    });
  }
}
