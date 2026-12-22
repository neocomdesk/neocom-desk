import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { mockPlannerColonies, type Colony } from '../../../../e2e/support/piColonies';
import { switchLanguage } from '../kit/languageShots';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7702-shots';
mkdirSync(OUT, { recursive: true });

const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'] as const;
const DESKTOP = { viewport: { width: 1440, height: 900 }, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };

const SIX: Colony[] = [40009077, 40009080, 40009082, 40000005, 40009078, 40009081].map(
  (planetId, i) => ({
    planetId,
    systemId: 30000142,
    type: ['barren', 'temperate', 'gas', 'oceanic', 'lava', 'ice'][i],
    level: 4,
    extracts: [[2267, 2268, 2309, 2310][i % 4]],
    heads: 8,
  })
);

async function open(page: Page, colonies: Colony[]) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.addInitScript(() => {
    const stub = {
      permission: 'default',
      requestPermission: async () => (stub.permission = 'granted'),
    };
    Object.defineProperty(window, 'Notification', { configurable: true, value: stub });
  });
  await openWorld(page, './planetary-industry/colonies', {
    overview: false,
    warm: false,
    before: async (p) => {
      await mockPlannerColonies(p, colonies);
    },
  });
}

const row = (page: Page) => page.locator('main p[role="status"]').last();

async function shoot(page: Page, name: string) {
  await expect(row(page)).toBeVisible({ timeout: 90_000 });
  await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (overflow) console.log('OVERFLOW', name);
}

for (const [size, use] of [
  ['1440', DESKTOP],
  ['390', PHONE],
] as const) {
  test.describe(size, () => {
    test.use(use);
    test('offer in every language, then confirmed', async ({ page }) => {
      await open(page, SIX);
      for (const locale of LOCALES) {
        await switchLanguage(page, locale);
        await shoot(page, `${locale}-${size}`);
      }
      await switchLanguage(page, 'en');
      await page.getByRole('button', { name: 'Alert me' }).click();
      await expect(row(page)).toContainText('Extractor alerts are on');
      for (const locale of LOCALES) {
        await switchLanguage(page, locale);
        await shoot(page, `confirmed-${locale}-${size}`);
      }
    });
    test('one colony', async ({ page }) => {
      await open(page, SIX.slice(0, 1));
      await shoot(page, `one-colony-${size}`);
    });
  });
}

for (const width of [320, 1024]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: 800 }, hasTouch: width < 500 });
    test('en and de', async ({ page }) => {
      await open(page, SIX);
      for (const locale of ['en', 'de'] as const) {
        await switchLanguage(page, locale);
        await shoot(page, `${locale}-${width}`);
      }
    });
  });
}

test.describe('iphone', () => {
  test.use({
    ...PHONE,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  test('install wording', async ({ page }) => {
    await open(page, SIX);
    for (const locale of LOCALES) {
      await switchLanguage(page, locale);
      await shoot(page, `iphone-${locale}-390`);
    }
  });
});

test('contact sheet', async ({ page }) => {
  const cell = (file: string, width: number) =>
    `<figure style="margin:0"><img width="${width}" src="data:image/png;base64,${readFileSync(`${OUT}/${file}.png`).toString('base64')}"><figcaption>${file}</figcaption></figure>`;
  const rows = LOCALES.map(
    (l) =>
      `<div style="display:flex;gap:8px;margin-bottom:8px">${cell(`${l}-1440`, 720)}${cell(`${l}-390`, 220)}${cell(`confirmed-${l}-390`, 220)}${cell(`iphone-${l}-390`, 220)}</div>`
  );
  await page.setViewportSize({ width: 1420, height: 600 });
  await page.setContent(
    `<body style="margin:8px;background:#000;color:#fff;font:14px sans-serif">${rows.join('')}</body>`
  );
  await page.screenshot({ path: `${OUT}/contact-sheet.jpg`, fullPage: true, quality: 70 });
});
