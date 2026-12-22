import { test, type Browser, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { installEsiMock } from '../../../../e2e/support/mockEsi';
import { installSsoMock } from '../../../../e2e/support/mockSso';
import { installMockedNetwork } from '../../../../e2e/support/testBase';
import { APP_URL } from '../kit/appUrl';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7700-shots';
mkdirSync(OUT, { recursive: true });

const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const SIZES = [
  { id: 'desktop', width: 1440, height: 900, hasTouch: false },
  { id: 'mobile', width: 390, height: 844, hasTouch: true },
];
const SKILLS = [3300, 3301, 3302, 3303, 3304, 3305, 3306, 3413, 3416, 3426, 3449, 3452];
const report: string[] = [];

async function open(browser: Browser, locale: string, size: (typeof SIZES)[number]) {
  const context = await browser.newContext({
    locale,
    baseURL: APP_URL,
    colorScheme: 'dark',
    viewport: { width: size.width, height: size.height },
    hasTouch: size.hasTouch,
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await installMockedNetwork(page, APP_URL);
  await installSsoMock(page);
  await installEsiMock(page);
  return { context, page };
}

async function snap(page: Page, name: string) {
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  report.push(`${name} overflow=${overflow}`);
  await page.screenshot({ path: `${OUT}/${name}.png`, animations: 'disabled' });
}

async function seedPlan(page: Page) {
  await page.evaluate(async (skills) => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve) => {
      const tx = database.transaction('skillPlans', 'readwrite');
      tx.objectStore('skillPlans').put({
        id: 'shot-plan',
        characterId: -1,
        name: 'Gunnery core',
        entries: skills.map((skillTypeID) => ({ skillTypeID, targetLevel: 3 })),
        remapCount: 0,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
    });
    database.close();
  }, SKILLS);
}

async function states(page: Page, suffix: string) {
  await page.goto('./skills/plans');
  await page.locator('main h1').waitFor();
  await page.waitForTimeout(2500);
  await snap(page, `empty-${suffix}`);
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve) => {
      const tx = database.transaction('skillPlans', 'readwrite');
      tx.objectStore('skillPlans').put({
        id: 'blank-plan',
        characterId: -1,
        name: 'New plan',
        entries: [],
        remapCount: 0,
        updatedAt: 1,
      });
      tx.oncomplete = () => resolve();
    });
    database.close();
  });
  await page.goto('./skills/plans/blank-plan');
  await page.waitForTimeout(4000);
  await snap(page, `newplan-${suffix}`);
  for (const tab of ['trained', 'certificates']) {
    await page.goto(`./skills/${tab}`);
    await page.waitForTimeout(2000);
    await snap(page, `${tab}-${suffix}`);
  }
  await seedPlan(page);
  await page.goto('./skills/plans/shot-plan');
  await page.waitForTimeout(5000);
  await snap(page, `plan-${suffix}`);
  const search = page.locator('main input[type="search"], main input[role="combobox"]').first();
  await search.fill('a');
  await search.scrollIntoViewIfNeeded();
  await snap(page, `picker-${suffix}`);
}

for (const size of SIZES) {
  for (const locale of LOCALES) {
    test(`${locale} ${size.id}`, async ({ browser }) => {
      const { context, page } = await open(browser, locale, size);
      await states(page, `${locale}-${size.id}`);
      if (locale === 'en') {
        await page.goto('./');
        await page
          .getByRole('button', { name: /Log in with EVE Online/ })
          .first()
          .click();
        await page.waitForURL(/\/overview$/);
        await page.goto('./skills/plans/shot-plan');
        await page.waitForTimeout(5000);
        await snap(page, `after-login-${size.id}`);
      }
      await context.close();
    });
  }
}

for (const width of [320, 1024]) {
  for (const locale of ['de', 'ru']) {
    test(`${locale} ${width}`, async ({ browser }) => {
      const { context, page } = await open(browser, locale, {
        id: String(width),
        width,
        height: 800,
        hasTouch: width < 700,
      });
      await states(page, `${locale}-${width}`);
      await context.close();
    });
  }
}

test('contact sheets', async ({ page }) => {
  for (const state of ['plan', 'empty', 'picker']) {
    const cells = LOCALES.flatMap((locale) =>
      SIZES.map((size) => {
        const data = readFileSync(`${OUT}/${state}-${locale}-${size.id}.png`).toString('base64');
        const width = size.id === 'desktop' ? 720 : 270;
        return `<figure><figcaption>${locale} ${size.width}×${size.height}</figcaption><img width="${width}" src="data:image/png;base64,${data}"></figure>`;
      })
    ).join('');
    await page.setContent(
      `<body style="margin:0;background:#222;color:#fff;font:16px sans-serif;display:grid;grid-template-columns:720px 270px;gap:8px;width:1000px">${cells}</body>`
    );
    await page.screenshot({ path: `${OUT}/sheet-${state}.jpg`, fullPage: true, quality: 70 });
  }
  writeFileSync(`${OUT}/report.txt`, report.join('\n'));
  console.log(report.join('\n'));
});
