import { expect, type Page } from '@playwright/test';
import { DEFAULT_LANGUAGE, LANGUAGES, type LanguageCode } from '../../../../src/i18n/languages';

const LANGUAGE_MODULE = '/src/i18n/language.ts';

async function switchLanguage(page: Page, code: LanguageCode): Promise<void> {
  await page.evaluate(
    async ([module, next]) => {
      const { chooseLanguage } = (await import(module)) as {
        chooseLanguage: (language: string) => Promise<void>;
      };
      await chooseLanguage(next);
    },
    [LANGUAGE_MODULE, code]
  );
  await expect(page.locator('html')).toHaveAttribute('lang', code);
}

export async function shootAllLanguages(page: Page, pathPrefix: string): Promise<LanguageCode[]> {
  const overflowing: LanguageCode[] = [];
  for (const { code } of LANGUAGES) {
    await switchLanguage(page, code);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${pathPrefix}-${code}.png`, scale: 'css' });
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (overflows) overflowing.push(code);
  }
  await switchLanguage(page, DEFAULT_LANGUAGE);
  console.log(`${pathPrefix}: page overflows sideways in [${overflowing.join(', ')}]`);
  return overflowing;
}
