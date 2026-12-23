// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { SIGNED_IN_SHELL_HINT_KEY } from '@/app/signedInShellHint';
import './index';
import {
  LANGUAGE_STORAGE_KEY,
  chooseLanguage,
  detectLanguage,
  hasTranslations,
  initLanguage,
} from './language';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('detectLanguage', () => {
  it('uses the browser language list', () => {
    vi.stubGlobal('navigator', { languages: ['ru-RU', 'en'] });
    expect(detectLanguage()).toBe('ru');
  });

  it('lets a saved choice beat the browser', () => {
    vi.stubGlobal('navigator', { languages: ['ru-RU'] });
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ja');
    expect(detectLanguage()).toBe('ja');
  });

  it('is English when the browser language is not supported', () => {
    vi.stubGlobal('navigator', { languages: ['pt-BR'] });
    expect(detectLanguage()).toBe('en');
  });
});

describe('initLanguage on a language home page', () => {
  afterEach(async () => {
    window.history.replaceState(null, '', '/');
    await chooseLanguage('en');
  });

  it.each(['/ru', '/ru/'])('opens %s in Russian and remembers it', async (path) => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'de');
    window.history.replaceState(null, '', path);
    await initLanguage();
    expect(i18n.language).toBe('ru');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ru');
  });

  it('leaves a signed-in pilot with their own language', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'de');
    localStorage.setItem(SIGNED_IN_SHELL_HINT_KEY, '1');
    window.history.replaceState(null, '', '/ru/');
    await initLanguage();
    expect(i18n.language).toBe('de');
  });
});

describe('hasTranslations', () => {
  it('is always true for English', () => {
    expect(hasTranslations('en')).toBe(true);
  });
});
