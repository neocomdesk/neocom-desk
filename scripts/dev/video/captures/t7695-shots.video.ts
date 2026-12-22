import { expect, test, type Browser, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { APP_URL } from '../kit/appUrl';
import { hideSandboxNoise } from '../kit/recorder';
import { T } from '../world/catalog';
import { MIRA, STATIONS } from '../world/cast';
import { setSetting } from '../world/seed';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7695-shots';
mkdirSync(OUT, { recursive: true });

const LANGS = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const HOUR = 3_600_000;
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
};

const pasteLabel = (lang: string): string =>
  JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).shortcuts.paste;

async function installJobs(page: Page) {
  const job = (id: number, done: number, product: number) => ({
    job_id: id,
    activity_id: 1,
    blueprint_id: 2_100_000_000 + id,
    blueprint_type_id: 691,
    product_type_id: product,
    facility_id: STATIONS.tunttaras,
    station_id: STATIONS.tunttaras,
    output_location_id: STATIONS.tunttaras,
    runs: 10,
    licensed_runs: 10,
    cost: 250_000,
    start_date: new Date(Date.now() - done * HOUR - 60_000).toISOString(),
    end_date: new Date(Date.now() + (100 - done) * HOUR - 60_000).toISOString(),
    status: done === 100 ? 'ready' : 'active',
  });
  await page.route(`**/characters/${MIRA.id}/industry/jobs**`, (route) =>
    route.fulfill({
      json: [
        job(1, 0, T.rifter),
        job(2, 7, T.hurricane),
        job(3, 99, T.retriever),
        job(4, 100, T.capBooster400),
      ],
    })
  );
}

async function open(browser: Browser, size: keyof typeof SIZES, path: string) {
  const context = await browser.newContext({
    ...SIZES[size],
    baseURL: APP_URL,
    colorScheme: 'dark',
  });
  const page = await context.newPage();
  await hideSandboxNoise(page);
  await openWorld(page, path, { active: 'mira', before: installJobs, warm: false });
  expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(size === 'phone');
  return { context, page };
}

async function setLanguage(page: Page, lang: string) {
  await page.evaluate((code) => localStorage.setItem('neocom.language', code), lang);
  await page.reload();
  await page.waitForFunction((code) => document.documentElement.lang === code, lang);
}

async function showJobs(page: Page) {
  const viewport = page.viewportSize()!;
  if (viewport.width >= 640) {
    await page.locator('main section button[aria-expanded="false"]').first().click();
  }
  await page.getByRole('progressbar').first().waitFor();
}

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const figures = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="progressbar"]')]
      .filter((bar) => (bar as HTMLElement).offsetParent !== null)
      .map((bar) => {
        const figure = bar.parentElement!.lastElementChild as HTMLElement;
        const range = document.createRange();
        range.selectNodeContents(figure);
        const rects = [...range.getClientRects()];
        return {
          text: figure.textContent,
          lines: new Set(rects.map((r) => Math.round(r.top))).size,
          overflow: figure.scrollWidth - figure.clientWidth,
          width: figure.getBoundingClientRect().width,
          bar: bar.getBoundingClientRect().width,
          column: (bar.closest('td') ?? figure).getBoundingClientRect().width,
        };
      })
  );

function sheet(names: string[], columns: number, width: number) {
  return `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${columns},${width}px);gap:8px;padding:8px;font:16px sans-serif">${names
    .map(
      (name) =>
        `<figure style="margin:0"><figcaption>${name}</figcaption><img width="${width}" src="data:image/png;base64,${readFileSync(`${OUT}/${name}.png`).toString('base64')}"></figure>`
    )
    .join('')}</body>`;
}

const spills = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('dt, dd')]
      .filter((e) => e.scrollWidth > e.clientWidth)
      .map((e) => `${e.tagName} ${e.textContent} ${e.scrollWidth}>${e.clientWidth}`)
  );

async function contactSheet(browser: Browser, name: string, names: string[], width: number) {
  const context = await browser.newContext({ viewport: { width: width * 4 + 40, height: 600 } });
  const page = await context.newPage();
  await page.setContent(sheet(names, 4, width));
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  await context.close();
}

test('jobs and help in every language', async ({ browser }) => {
  const report: unknown[] = [];
  for (const size of ['phone', 'desktop'] as const) {
    for (const [screen, path] of [
      ['jobs', './industry'],
      ['help', './help?tab=shortcuts'],
    ]) {
      const { context, page } = await open(browser, size, path);
      const names: string[] = [];
      for (const lang of LANGS) {
        await setLanguage(page, lang);
        if (screen === 'jobs') await showJobs(page);
        else await page.locator('dt').first().waitFor();
        await page.waitForTimeout(1_500);
        const name = `${screen}-${size}-${lang}`;
        if (screen === 'help' && size === 'phone') {
          await expect(page.locator('main dt').first()).toHaveText(pasteLabel(lang));
        }
        await page.screenshot({
          path: `${OUT}/${name}.png`,
          fullPage: screen === 'help' && size === 'desktop',
        });
        names.push(name);
        report.push({
          name,
          sideways: await sideways(page),
          figures: await figures(page),
          spills: await spills(page),
        });
      }
      await contactSheet(browser, `sheet-${screen}-${size}`, names, size === 'phone' ? 320 : 640);
      if (screen === 'help' && size === 'phone') {
        await page.setViewportSize({ width: 320, height: 844 });
        for (const lang of LANGS) {
          await setLanguage(page, lang);
          await page.locator('dt').first().waitFor();
          await expect(page.locator('main dt').first()).toHaveText(pasteLabel(lang));
          report.push({
            name: `help-320-${lang}`,
            sideways: await sideways(page),
            figures: [],
            spills: await spills(page),
          });
        }
        await page.setViewportSize(SIZES.phone.viewport);
      }
      await setLanguage(page, 'en');
      for (const width of size === 'phone' ? [320, 390] : [1024, 1440]) {
        for (const scale of [0.875, 1, 1.125, 1.25]) {
          await page.setViewportSize({ width, height: SIZES[size].viewport.height });
          await setSetting(page, 'fontScale', scale);
          await page.evaluate((s) => localStorage.setItem('neocom:font-scale', String(s)), scale);
          await page.reload();
          if (screen === 'jobs') await showJobs(page);
          else await page.locator('dt').first().waitFor();
          await page.waitForTimeout(1_500);
          const name = `${screen}-${width}-x${scale}`;
          await page.screenshot({ path: `${OUT}/${name}.png` });
          report.push({
            name,
            sideways: await sideways(page),
            figures: await figures(page),
            spills: await spills(page),
          });
        }
      }
      await context.close();
    }
  }
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report));
});

test('boot tip in every language', async ({ browser }) => {
  for (const size of ['phone', 'desktop'] as const) {
    const names: string[] = [];
    for (const lang of LANGS) {
      const context = await browser.newContext({
        ...SIZES[size],
        baseURL: APP_URL,
        colorScheme: 'dark',
      });
      await context.addInitScript((code) => {
        localStorage.setItem('neocom.language', code);
        Math.random = () => 0;
        IDBFactory.prototype.open = () => new EventTarget() as IDBOpenDBRequest;
      }, lang);
      const page = await context.newPage();
      await hideSandboxNoise(page);
      await page.goto('./');
      await page
        .locator('p[aria-hidden="true"]')
        .filter({ visible: true, hasText: /\S/ })
        .first()
        .waitFor();
      const name = `boot-${size}-${lang}`;
      await page.screenshot({ path: `${OUT}/${name}.png` });
      names.push(name);
      await context.close();
    }
    await contactSheet(browser, `sheet-boot-${size}`, names, size === 'phone' ? 320 : 640);
  }
});
