import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { MOBILE_TABS_KEY } from '../../../../src/lib/mobileTabs';
import { ALL_SCOPES } from '../world/seed';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7697-shots';
mkdirSync(OUT, { recursive: true });

const LANGUAGES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

async function open(
  page: Page,
  size: { width: number; height: number },
  lang: string,
  signedIn: boolean
) {
  await page.setViewportSize(size);
  await hideSandboxNoise(page);
  await page.addInitScript((code) => localStorage.setItem('neocom.language', code), lang);
  await openWorld(page, './travel', {
    warm: false,
    visitor: !signedIn,
    scopes: signedIn ? ALL_SCOPES.filter((s) => !/esi-(assets|mail)\./.test(s)) : undefined,
    settings: signedIn
      ? [{ key: MOBILE_TABS_KEY, value: ['/overview', '/assets', '/mail', '/industry'] }]
      : [],
  });
  await page.waitForTimeout(4000);
}

async function shot(page: Page, name: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 0) console.log('OVERFLOW', name, overflow);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

async function phone(page: Page, name: string) {
  await shot(page, `${name}-tabbar`);
  await page.locator('nav').last().getByRole('button').last().click();
  await page.waitForTimeout(900);
  await shot(page, `${name}-more`);
}

for (const [state, signedIn] of [
  ['visitor', false],
  ['scope', true],
] as const) {
  for (const lang of signedIn ? ['en', 'de'] : LANGUAGES) {
    test(`${state} ${lang} desktop`, async ({ page }) => {
      await open(page, DESKTOP, lang, signedIn);
      await shot(page, `${state}-${lang}-1440`);
      await page.screenshot({
        path: `${OUT}/${state}-${lang}-rail.png`,
        clip: { x: 0, y: 0, width: 240, height: 900 },
      });
    });
    test(`${state} ${lang} phone`, async ({ page }) => {
      await open(page, PHONE, lang, signedIn);
      await phone(page, `${state}-${lang}-390`);
    });
  }
}

for (const lang of ['de', 'ru']) {
  test(`narrow ${lang}`, async ({ page }) => {
    await open(page, { width: 320, height: 700 }, lang, false);
    await phone(page, `visitor-${lang}-320`);
  });
  test(`laptop ${lang}`, async ({ page }) => {
    await open(page, { width: 1024, height: 800 }, lang, false);
    await shot(page, `visitor-${lang}-1024`);
  });
}

for (const [state, signedIn] of [
  ['visitor', false],
  ['scope', true],
] as const) {
  test(`${state} customize`, async ({ page }) => {
    await open(page, PHONE, 'en', signedIn);
    await page.locator('nav').last().getByRole('button').last().click();
    await page.getByRole('button', { name: 'Hide or color pages' }).click();
    await page.waitForTimeout(900);
    await shot(page, `${state}-en-390-customize`);
  });
}
