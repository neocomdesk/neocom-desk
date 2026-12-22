import type { i18n as I18n } from 'i18next';
import { summarizeDigestKeys } from '@/engine/dailyDigest';
import { DAY_MS } from '@/lib/age';
import { fallbackNotificationOptions } from './notificationOptions';
import { withoutSnoozed } from './snooze';
import type { NotificationEventId } from './events';
import type { PushEnv } from './pushHandler';

export const DIGEST_STATE_KEY = 'notifications.dailyDigestState';

const DIGEST_TAG = 'push:daily-digest';

export interface DigestState {
  language: string;
  copy?: Record<string, string>;
  rows: Record<
    string,
    {
      characterId: number;
      eventId: NotificationEventId;
      title: string;
      body: string;
      fireAt: number;
      digestAt?: number;
    }
  >;
}

export interface DigestPush {
  keys: string[];
  jobs: number;
  planets: number;
}

export function parseDigestPush(rawText: string | null): DigestPush | null {
  try {
    const data = (JSON.parse(rawText ?? '') as { data?: Record<string, unknown> })?.data;
    if (data?.digest !== '1') return null;
    const keys = JSON.parse(String(data.keys)) as unknown;
    if (!Array.isArray(keys)) return null;
    return {
      keys: keys.filter((key): key is string => typeof key === 'string'),
      jobs: Number(data.jobs) || 0,
      planets: Number(data.planets) || 0,
    };
  } catch {
    return null;
  }
}

export async function handleDigestPush(
  env: PushEnv,
  i18n: I18n,
  push: DigestPush,
  now: number
): Promise<void> {
  const [state, snoozed] = await Promise.all([
    env.digestState?.().catch(() => undefined),
    env.snoozed?.().catch(() => undefined),
  ]);
  const lng = state?.copy ? state.language : 'en';
  if (state?.copy) {
    i18n.addResourceBundle(
      lng,
      'translation',
      { notifications: { dailyDigest: state.copy } },
      true,
      true
    );
  }
  const t = (key: string, vars?: Record<string, unknown>) =>
    i18n.t(`notifications.dailyDigest.${key}`, { lng, ...vars });

  const listed = push.keys.map((id) => ({ id }));
  const awake = new Set(withoutSnoozed(listed, snoozed ?? {}, now).map((entry) => entry.id));
  const all = summarizeDigestKeys(push.keys);
  const shown = summarizeDigestKeys([...awake]);
  const jobs = push.jobs - (all.jobs - shown.jobs);
  const planets = push.planets - (all.planets - shown.planets);
  const parts = [
    ...(jobs > 0 ? [t('jobs', { count: jobs })] : []),
    ...(planets > 0 ? [t('planets', { count: planets })] : []),
  ];

  const empty = parts.length === 0;
  const notify = env.showNotification(t('title'), {
    ...fallbackNotificationOptions(empty ? t('allSnoozed') : parts.join(' · ')),
    tag: DIGEST_TAG,
    ...(empty ? { silent: true, renotify: false } : {}),
  });
  const truncated = all.jobs < push.jobs || all.planets < push.planets;
  const unlisted = truncated
    ? Object.entries(state?.rows ?? {})
        .filter(([, row]) => row.digestAt !== undefined && row.digestAt <= now)
        .filter(([, row]) => now - (row.digestAt ?? 0) < DAY_MS)
        .map(([id]) => id)
    : [];
  const feedWrites = [...new Set([...push.keys, ...unlisted])].map((id) => {
    const row = state?.rows[id];
    if (!row) return Promise.resolve();
    const { characterId, eventId, title, body, fireAt } = row;
    return env.recordFeedEntry({
      characterId,
      eventId,
      title,
      body,
      id,
      firedAt: Math.min(fireAt, now),
      notifiedHereAt: now,
    });
  });
  await Promise.allSettled([notify, ...feedWrites]);
}
