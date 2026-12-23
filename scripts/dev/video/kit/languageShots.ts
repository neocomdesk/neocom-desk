import { expect, type Locator, type Page } from '@playwright/test';
import { DEFAULT_LANGUAGE, LANGUAGES, type LanguageCode } from '../../../../src/i18n/languages';

const LANGUAGE_MODULE = '/src/i18n/language.ts';

export async function switchLanguage(page: Page, code: LanguageCode): Promise<void> {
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

export async function shootAllLanguages(
  page: Page,
  pathPrefix: string,
  {
    languages = LANGUAGES.map((l) => l.code),
    fullPage,
    target,
  }: { languages?: LanguageCode[]; fullPage?: boolean; target?: Locator } = {}
): Promise<void> {
  const overflowing: LanguageCode[] = [];
  for (const code of languages) {
    await switchLanguage(page, code);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const shot = { path: `${pathPrefix}-${code}.png`, scale: 'css' } as const;
    await (target ? target.screenshot(shot) : page.screenshot({ ...shot, fullPage }));
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (overflows) overflowing.push(code);
  }
  await switchLanguage(page, DEFAULT_LANGUAGE);
  console.log(`${pathPrefix}: page overflows sideways in [${overflowing.join(', ')}]`);
}
