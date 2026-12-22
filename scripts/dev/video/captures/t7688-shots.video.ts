import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7688-shots';
mkdirSync(OUT, { recursive: true });

async function signOut(page: Page, language: string): Promise<void> {
  await page.evaluate(async (code) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['characters', 'tokens', 'settings'], 'readwrite');
      for (const store of ['characters', 'tokens', 'settings']) tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
    localStorage.clear();
    localStorage.setItem('neocom.language', code);
  }, language);
}

const VIEWS = [
  { name: '1440', width: 1440, height: 900, touch: false, langs: 'en de es fr ja ko ru zh' },
  { name: '390', width: 390, height: 844, touch: true, langs: 'en de es fr ja ko ru zh' },
  { name: '1024', width: 1024, height: 800, touch: false, langs: 'de fr ru ja ko zh' },
  { name: '320', width: 320, height: 700, touch: true, langs: 'de fr ru ja ko zh' },
] as const;

for (const view of VIEWS) {
  test.describe(view.name, () => {
    test.use({ hasTouch: view.touch, isMobile: view.touch });
    for (const language of view.langs.split(' ')) {
      test(`${language} ${view.name}`, async ({ page }) => {
        const words = JSON.parse(readFileSync(`src/i18n/locales/${language}.json`, 'utf8')).market
          .appraisal;
        const shot = async (state: string) => {
          await page.waitForTimeout(700);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          );
          expect(overflow).toBeLessThanOrEqual(0);
          await page.screenshot({
            path: `${OUT}/${state}-${language}-${view.name}.png`,
            scale: 'css',
          });
        };
        await page.setViewportSize({ width: view.width, height: view.height });
        await hideSandboxNoise(page);
        await openWorld(page, './market', { warm: false });
        await signOut(page, language);
        await page.goto('./market/appraisal');
        const box = page.locator('#market-appraisal-text');
        await box.waitFor({ timeout: 60_000 });
        const apple = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform));
        const hint = view.touch
          ? words.pastePlaceholder_touch
          : words.pastePlaceholder.replace('{{key}}', apple ? '⌘V' : 'Ctrl V');
        await expect(box).toHaveAttribute('placeholder', hint);
        await shot('empty');
        await page.getByRole('button', { name: words.useExample, exact: true }).click();
        await expect(box).toHaveValue(/Damage Control II/);
        await shot('filled');
        if (view.name === '390') {
          await page.setViewportSize({ width: view.width, height: 460 });
          await box.focus();
          await shot('keyboard-filled');
          await box.fill('');
          await shot('keyboard-empty');
          await page.setViewportSize({ width: view.width, height: view.height });
          await page.getByRole('button', { name: words.useExample, exact: true }).click();
        }
        await page.getByRole('button', { name: words.appraise, exact: true }).click();
        await page
          .getByRole('row', { name: /Damage Control II/ })
          .or(page.getByText('Damage Control II', { exact: true }))
          .first()
          .waitFor({ timeout: 60_000 });
        if (language === 'en') await shot('result');
      });
    }
  });
}
