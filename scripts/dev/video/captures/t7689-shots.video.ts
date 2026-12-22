import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
const LANGUAGE_STORAGE_KEY = 'neocom.language';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7689-shots';
mkdirSync(OUT, { recursive: true });

const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

async function shoot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(900);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 0) console.log(`OVERFLOW ${name} ${overflow}px`);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

async function openVisitor(page: Page, locale: string): Promise<void> {
  await hideSandboxNoise(page);
  await openWorld(page, './industry/plans', { visitor: true });
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    LANGUAGE_STORAGE_KEY,
    locale,
  ] as const);
  await page.reload();
  await page.locator('main input[type=search]').waitFor({ timeout: 90_000 });
}

async function toList(page: Page): Promise<void> {
  await page.waitForTimeout(1500);
  await page
    .locator('main input[type=search]')
    .first()
    .evaluate((node) => node.scrollIntoView({ block: 'center' }));
}

function copy(locale: string): { example: string } {
  const json = JSON.parse(readFileSync(`src/i18n/locales/${locale}.json`, 'utf8'));
  return { example: json.industry.firstPlan.example.replace('{{name}}', 'Rifter') };
}

async function flow(page: Page, locale: string, size: string): Promise<void> {
  await openVisitor(page, locale);
  await shoot(page, `${locale}-${size}-first`);
  await page.getByRole('button', { name: copy(locale).example }).click();
  await shoot(page, `${locale}-${size}-example`);
  await page.locator('main ul button').first().click();
  await page.waitForURL(/\/industry\/plans\/.+/);
  await page.waitForTimeout(3000);
  await shoot(page, `${locale}-${size}-plan`);
}

for (const [size, use] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use(use);
    for (const locale of LOCALES) {
      test(`${locale} ${size}`, async ({ page }) => flow(page, locale, size));
    }
    test(`states ${size}`, async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, './industry/plans', { warm: false });
      await page.locator('main input[type=search]').waitFor({ timeout: 90_000 });
      await toList(page);
      await shoot(page, `en-${size}-signedin-empty`);
      await page.getByRole('button', { name: 'New Build Group' }).click();
      await toList(page);
      await shoot(page, `en-${size}-groups-only`);
      await page.getByRole('searchbox', { name: 'Add Build Plan' }).fill('Rifter');
      await page.locator('main ul button').first().click();
      await toList(page);
      await shoot(page, `en-${size}-populated`);
      await page.goto('./industry/plans?plans.activity=reaction');
      await page.locator('main input[type=search]').first().waitFor();
      await toList(page);
      await shoot(page, `en-${size}-filtered`);
    });
  });
}

for (const width of [320, 1024]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: width === 320 ? 568 : 800 }, hasTouch: width === 320 });
    for (const locale of ['de', 'ru', 'ja', 'zh']) {
      test(`${locale} ${width}`, async ({ page }) => {
        await openVisitor(page, locale);
        await page.getByRole('button', { name: copy(locale).example }).click();
        await shoot(page, `${locale}-${width}-example`);
      });
    }
  });
}
