import { activeLocale } from '@/i18n/activeLocale';
function clockFor(timeZone: string | undefined): Intl.DateTimeFormatOptions {
  return timeZone === 'UTC' ? { hourCycle: 'h23' } : {};
}

const formatters = new Map<Intl.DateTimeFormatOptions, Map<string, Intl.DateTimeFormat>>();

function hostZoneKey(): string {
  const january = new Date(2026, 0, 1).getTimezoneOffset();
  const july = new Date(2026, 6, 1).getTimezoneOffset();
  return `local ${january} ${july}`;
}

function formatterFor(
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined
): Intl.DateTimeFormat {
  const zoneKey = `${activeLocale() ?? ''}|${timeZone ?? hostZoneKey()}`;
  let byZone = formatters.get(options);
  if (!byZone) formatters.set(options, (byZone = new Map()));
  let formatter = byZone.get(zoneKey);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(activeLocale(), {
      ...options,
      ...clockFor(timeZone),
      timeZone,
    });
    byZone.set(zoneKey, formatter);
  }
  return formatter;
}

function format(date: Date, options: Intl.DateTimeFormatOptions, timeZone?: string): string {
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  return formatterFor(options, timeZone).format(date);
}

const TIMESTAMP_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatTimestamp(date: Date, timeZone?: string): string {
  return format(date, TIMESTAMP_OPTIONS, timeZone);
}

const DATE_ONLY_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
};

export function formatDateOnly(date: Date, timeZone?: string): string {
  return format(date, DATE_ONLY_OPTIONS, timeZone);
}

const CALENDAR_OPTIONS: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatCalendarTimestamp(date: Date, timeZone?: string): string {
  return format(date, CALENDAR_OPTIONS, timeZone);
}

const FULL_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatFullTimestamp(date: Date, timeZone?: string): string {
  return format(date, FULL_OPTIONS, timeZone);
}

const TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

export function formatTimeOfDay(date: Date, timeZone?: string): string {
  return format(date, TIME_OPTIONS, timeZone);
}

const SPLIT_TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

export function splitTimestamp(date: Date, timeZone?: string): { date: string; time: string } {
  const full = formatTimestamp(date, timeZone);
  const time = format(date, SPLIT_TIME_OPTIONS, timeZone);
  if (!time || !full.endsWith(time)) return { date: full, time: '' };
  return { date: full.slice(0, full.length - time.length), time };
}

const WEEKDAY_OPTIONS: Intl.DateTimeFormatOptions = { weekday: 'short' };

export function formatWeekday(date: Date, timeZone?: string): string {
  return format(date, WEEKDAY_OPTIONS, timeZone);
}

const MONTH_DAY_OPTIONS: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function formatMonthDay(date: Date, timeZone?: string): string {
  return format(date, MONTH_DAY_OPTIONS, timeZone);
}

const WEEKDAY_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
};

export function formatWeekdayDate(date: Date, timeZone?: string): string {
  return format(date, WEEKDAY_DATE_OPTIONS, timeZone);
}

const WEEKDAY_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  ...WEEKDAY_DATE_OPTIONS,
  hour: 'numeric',
  minute: '2-digit',
};

export function formatWeekdayTimestamp(date: Date, timeZone?: string): string {
  return format(date, WEEKDAY_TIME_OPTIONS, timeZone);
}

export function formatTimeSpan(start: Date, end: Date, timeZone?: string): string {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'Invalid Date';
  return formatterFor(WEEKDAY_TIME_OPTIONS, timeZone).formatRange(start, end);
}

const MONTH_YEAR_OPTIONS: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' };

export function formatLongMonthYear(date: Date, timeZone?: string): string {
  return format(date, MONTH_YEAR_OPTIONS, timeZone);
}

export function minutesOfDayIn(timeZone: string): (ms: number) => number {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (ms) => {
    const parts = format.formatToParts(ms);
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return part('hour') * 60 + part('minute');
  };
}

export function formatUtcDay(date: string): string {
  return formatDateOnly(new Date(`${date}T00:00:00Z`), 'UTC');
}
