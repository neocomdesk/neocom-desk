import { describe, expect, it } from 'vitest';
import { handlePush, type PushEnv } from './pushHandler';
import { withDailyDigest, activeDigest } from './dailyDigestPrefs';
import { DEFAULT_NOTIFICATION_PREFERENCES } from './preferencesStore';
import type { NewNotificationFeedEntry } from './feed';
import type { AppNotificationOptions } from './notificationOptions';

const NOW = 1_000_000;
const push = (keys: string[]) =>
  JSON.stringify({
    data: { digest: '1', keys: JSON.stringify(keys), jobs: '2', planets: '1' },
  });

function fakeEnv(extra: Partial<PushEnv> = {}) {
  const shown: { title: string; options: AppNotificationOptions }[] = [];
  const feed: NewNotificationFeedEntry[] = [];
  const env: PushEnv = {
    showNotification: async (title, options) => void shown.push({ title, options }),
    recordFeedEntry: async (entry) => void feed.push(entry),
    ...extra,
  };
  return { env, shown, feed };
}

const KEYS = [
  '1:industryJobComplete:10',
  '2:industryJobComplete:11',
  '1:planetaryExtractionDone:40:5',
];

describe('daily summary push', () => {
  it('shows counts, opens Alerts and keeps one feed row per item', async () => {
    const row = {
      characterId: 1,
      eventId: 'industryJobComplete' as const,
      title: 't',
      body: 'b',
      fireAt: 5,
    };
    const { env, shown, feed } = fakeEnv({
      digestState: async () => ({ language: 'en', rows: { [KEYS[0]]: row } }),
    });
    await handlePush(env, push(KEYS), NOW);
    expect(shown[0].title).toBe('Production summary');
    expect(shown[0].options.body).toBe('2 jobs finished · Extraction ended on 1 planet');
    expect(shown[0].options.data).toEqual({ url: '/alerts' });
    expect(feed).toEqual([
      expect.objectContaining({ id: KEYS[0], firedAt: 5, notifiedHereAt: NOW }),
    ]);
  });

  it('leaves snoozed items out and omits an empty category', async () => {
    const { env, shown } = fakeEnv({
      snoozed: async () => ({ [`entry:${KEYS[2]}`]: NOW + 1 }),
    });
    await handlePush(env, push(KEYS), NOW);
    expect(shown[0].options.body).toBe('2 jobs finished');
  });

  it('turns off when the last category is deselected', () => {
    const on = withDailyDigest(DEFAULT_NOTIFICATION_PREFERENCES, { enabled: true });
    expect(activeDigest(on)?.hour).toBe(8);
    expect(activeDigest(withDailyDigest(on, { events: [] }))).toBeNull();
    expect(activeDigest({ ...on, pathsOff: ['timed'] })).toBeNull();
  });

  it('uses the saved language and its plural forms', async () => {
    const { default: ru } = await import('@/i18n/locales/ru.json');
    const bodies: string[] = [];
    for (const count of [1, 2, 5]) {
      const { env, shown } = fakeEnv({
        digestState: async () => ({ language: 'ru', copy: ru.notifications.dailyDigest, rows: {} }),
      });
      await handlePush(
        env,
        JSON.stringify({ data: { digest: '1', keys: '[]', jobs: String(count), planets: '0' } }),
        NOW
      );
      bodies.push(shown[0].options.body ?? '');
    }
    expect(bodies).toEqual(['Завершена 1 работа', 'Завершено 2 работы', 'Завершено 5 работ']);
  });

  it('keeps history for items too many to list in the push', async () => {
    const row = {
      characterId: 1,
      eventId: 'industryJobComplete' as const,
      title: 't',
      body: 'b',
      fireAt: 5,
      digestAt: NOW,
    };
    const { env, feed } = fakeEnv({
      digestState: async () => ({ language: 'en', rows: { '1:industryJobComplete:99': row } }),
    });
    await handlePush(env, push([KEYS[0]]), NOW);
    expect(feed.map((entry) => entry.id)).toEqual(['1:industryJobComplete:99']);
  });
});
