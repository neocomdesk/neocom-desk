import { DIGEST_EVENT_IDS, type DigestEventId } from '@/engine/dailyDigest';
import type { NotificationPreferencesValue } from './preferencesStore';

export interface DailyDigestPrefs {
  enabled: boolean;
  hour: number;
  events: DigestEventId[];
}

export const DEFAULT_DIGEST_HOUR = 8;

export function isDailyDigestPrefs(raw: unknown): raw is DailyDigestPrefs {
  if (typeof raw !== 'object' || raw === null) return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.enabled === 'boolean' &&
    typeof r.hour === 'number' &&
    Number.isInteger(r.hour) &&
    r.hour >= 0 &&
    r.hour < 24 &&
    Array.isArray(r.events) &&
    r.events.every((e) => (DIGEST_EVENT_IDS as readonly unknown[]).includes(e))
  );
}

export function dailyDigestView(value: NotificationPreferencesValue): DailyDigestPrefs {
  return (
    value.dailyDigest ?? {
      enabled: false,
      hour: DEFAULT_DIGEST_HOUR,
      events: [...DIGEST_EVENT_IDS],
    }
  );
}

export function withDailyDigest(
  value: NotificationPreferencesValue,
  patch: Partial<DailyDigestPrefs>
): NotificationPreferencesValue {
  const next = { ...dailyDigestView(value), ...patch };
  const dailyDigest =
    next.events.length > 0 ? next : { ...next, enabled: false, events: [...DIGEST_EVENT_IDS] };
  return { ...value, dailyDigest };
}

export function activeDigest(value: NotificationPreferencesValue): DailyDigestPrefs | null {
  const digest = value.dailyDigest;
  if (!digest?.enabled || !value.masterEnabled || value.browserEnabled === false) return null;
  return value.pathsOff?.includes('timed') ? null : digest;
}
