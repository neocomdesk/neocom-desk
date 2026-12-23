import { activeLocale } from '@/i18n/activeLocale';
import { DAY_MS } from '@/lib/age';
import { formatCalendarTimestamp } from '@/lib/timestamp';

export function formatEveDateTime(date: Date): string {
  return date.toISOString().slice(5, 16).replace('T', ' ');
}

const EVE_TIME_OF_DAY = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'UTC',
});

export function eveTimeOfDay(ms: number): string {
  return EVE_TIME_OF_DAY.format(new Date(ms));
}

export function eveClock(ms: number): string {
  const day = new Intl.DateTimeFormat(activeLocale() ?? 'en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return `${day.format(new Date(ms))} ${eveTimeOfDay(ms)}`;
}

const WEEK_MS = 7 * DAY_MS;

export function eveWhen(ms: number, nowMs: number): string {
  return Math.abs(ms - nowMs) < WEEK_MS ? eveClock(ms) : formatEveDateTime(new Date(ms));
}

export function eveCalendarTime(ms: number): string {
  return formatCalendarTimestamp(new Date(ms), 'UTC');
}
