import { describe, expect, it } from 'vitest';
import de from '@/i18n/locales/de.json';
import en from '@/i18n/locales/en.json';
import es from '@/i18n/locales/es.json';
import fr from '@/i18n/locales/fr.json';
import ja from '@/i18n/locales/ja.json';
import ko from '@/i18n/locales/ko.json';
import ru from '@/i18n/locales/ru.json';
import zh from '@/i18n/locales/zh.json';
import { WIDGET_KINDS } from './kinds';

describe('widget menu Show labels', () => {
  it('labels every Show value any widget kind offers', () => {
    const labels: Record<string, string> = en.overview.menu.showChoice;
    const missing = WIDGET_KINDS.flatMap((kind) => kind.shows).filter((show) => !labels[show]);
    expect(missing).toEqual([]);
  });

  it.each(Object.entries({ de, en, es, fr, ja, ko, ru, zh }))(
    'has its own Spending label in %s',
    (_, locale) => {
      const labels: Record<string, string> = locale.overview.menu.showChoice;
      expect(labels.spending?.trim()).toBeTruthy();
    }
  );
});
