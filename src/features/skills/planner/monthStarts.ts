import { stepFinish } from '@/lib/duration';
import { formatLongMonthYear } from '@/lib/timestamp';
import type { MergedRow } from './queueRows';

export function monthStarts(
  rows: readonly MergedRow[],
  startDate: Date | undefined,
  timeZone?: 'UTC'
): Map<string, string> {
  const starts = new Map<string, string>();
  if (!startDate) return starts;
  let current: string | undefined;
  for (const row of rows) {
    if (row.kind === 'marker') continue;
    const seconds = row.kind === 'entry' ? row.cumulativeSeconds : row.step.cumulativeSeconds;
    const month = formatLongMonthYear(stepFinish(seconds, startDate), timeZone);
    if (month !== current) starts.set(row.id, month);
    current = month;
  }
  if (starts.size < 2) starts.clear();
  return starts;
}
