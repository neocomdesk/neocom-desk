export const LANGUAGES = [
  { code: 'en', native: 'English' },
  { code: 'de', native: 'Deutsch' },
  { code: 'fr', native: 'Français' },
  { code: 'ru', native: 'Русский' },
  { code: 'ja', native: '日本語' },
  { code: 'ko', native: '한국어' },
  { code: 'es', native: 'Español' },
  { code: 'zh', native: '简体中文' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export function isLanguage(value: unknown): value is LanguageCode {
  return LANGUAGES.some((l) => l.code === value);
}

export function resolveLanguage(stored: string | null, browser: readonly string[]): LanguageCode {
  if (isLanguage(stored)) return stored;
  for (const tag of browser) {
    const primary = tag.toLowerCase().split('-')[0];
    if (isLanguage(primary)) return primary;
  }
  return DEFAULT_LANGUAGE;
}

export function homePath(code: LanguageCode): string {
  return code === DEFAULT_LANGUAGE ? '/' : `/${code}/`;
}

export const LANGUAGE_HOMES = LANGUAGES.filter(({ code }) => code !== DEFAULT_LANGUAGE).map(
  ({ code }) => ({ code, route: `/${code}` })
);

export function homeLanguage(pathname: string): LanguageCode | null {
  const bare = pathname.replace(/\/$/, '');
  return LANGUAGE_HOMES.find(({ route }) => route === bare)?.code ?? null;
}
