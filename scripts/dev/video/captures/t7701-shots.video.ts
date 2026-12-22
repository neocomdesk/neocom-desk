import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7701-shots';
mkdirSync(OUT, { recursive: true });

const LANGUAGES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const STATES = ['menu', 'empty', 'filled', 'error', 'editor', 'certified'];
const SIZES = [
  { width: 390, height: 844, langs: LANGUAGES },
  { width: 1440, height: 900, langs: LANGUAGES },
  { width: 320, height: 700, langs: ['de', 'ru'] },
  { width: 1024, height: 800, langs: ['de', 'ru'] },
];

async function shot(page: Page, name: string) {
  await page.waitForTimeout(700);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 0) console.log('OVERFLOW', name, overflow);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

for (const { width, height, langs } of SIZES) {
  test.describe(`${width}`, () => {
    test.use({ hasTouch: width < 600, isMobile: width < 600 });
    for (const lang of langs) {
      test(`${lang} ${width}`, async ({ page }) => {
        const { plans } = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'));
        await page.setViewportSize({ width, height });
        await hideSandboxNoise(page);
        await page.addInitScript((code) => localStorage.setItem('neocom.language', code), lang);
        await openWorld(page, './skills/plans', { warm: false, visitor: true });
        const openMenu = () =>
          page.getByRole('button', { name: plans.newPlanOptions, exact: true }).click();
        const dialog = page.getByRole('dialog');
        const run = () =>
          dialog.getByRole('button', { name: plans.importAction, exact: true }).click();

        await openMenu();
        await shot(page, `menu-${lang}-${width}`);
        await page.getByRole('menuitem', { name: plans.importFromTextOrFileItem }).click();
        await dialog.locator('textarea').waitFor();
        await shot(page, `empty-${lang}-${width}`);
        await dialog.locator('textarea').fill('Gunnery V\nSmall Hybrid Turret IV');
        await shot(page, `filled-${lang}-${width}`);
        await dialog.locator('textarea').fill('Gunnery V\nxyzzy nonsense line');
        await run();
        await dialog.locator('li').first().waitFor();
        await shot(page, `error-${lang}-${width}`);
        await dialog.getByRole('button', { name: plans.importApply, exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await shot(page, `editor-${lang}-${width}`);
        await page.goto('./skills/plans');
        await openMenu();
        await page.getByRole('menuitem', { name: plans.fromCertifiedItem }).click();
        await dialog.getByRole('radio').first().check();
        await shot(page, `certified-${lang}-${width}`);
      });
    }
  });
}

test('contact sheets', async ({ page }) => {
  for (const state of STATES) {
    const cell = (lang: string, width: number) => {
      const data = readFileSync(`${OUT}/${state}-${lang}-${width}.png`).toString('base64');
      return `<figure><figcaption>${state} · ${lang} · ${width}</figcaption><img src="data:image/png;base64,${data}" width="${width < 600 ? 260 : 480}"></figure>`;
    };
    await page.setViewportSize({ width: 2100, height: 800 });
    await page.setContent(
      `<style>body{margin:8px;background:#fff;font:14px sans-serif}div{display:flex;flex-wrap:wrap;gap:8px}figure{margin:0}img{display:block;border:1px solid #888}</style><div>${LANGUAGES.map((l) => cell(l, 390)).join('')}</div><div>${LANGUAGES.map((l) => cell(l, 1440)).join('')}</div>`
    );
    await page.screenshot({ path: `${OUT}/sheet-${state}.png`, fullPage: true });
  }
});
