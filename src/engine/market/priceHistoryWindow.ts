import { shiftUtcDate, utcDay } from '../localDay';

export type PriceHistoryRange = '7d' | '30d' | '90d' | '1y' | 'all';

export const PRICE_HISTORY_RANGES: readonly PriceHistoryRange[] = ['7d', '30d', '90d', '1y', 'all'];

export interface DateWindow {
  from: string;
  to: string;
}

export const RANGE_DAYS: Record<Exclude<PriceHistoryRange, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
};

export function rangeWindow(range: PriceHistoryRange, earliest: string, now: Date): DateWindow {
  const today = utcDay(now.getTime());
  return {
    from: range === 'all' ? earliest : shiftUtcDate(today, -RANGE_DAYS[range]),
    to: today,
  };
}

export function filterDateWindow<T extends { date: string }>(
  points: readonly T[],
  { from, to }: DateWindow
): T[] {
  return points.filter((p) => p.date >= from && p.date <= to);
}

export function calendarDates(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let date = from; date <= to; date = shiftUtcDate(date, 1)) dates.push(date);
  return dates;
}

export function windowIndices(
  dates: readonly string[],
  { from, to }: DateWindow
): [number, number] {
  const last = Math.max(0, dates.length - 1);
  const first = dates.findIndex((date) => date >= from);
  const start = first === -1 ? last : first;
  let end = last;
  while (end > start && dates[end]! > to) end--;
  return [start, end];
}
