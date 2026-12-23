import { journalDailyFlow, type JournalDayFlow } from '../journalDailyFlow';
import type { JournalRow } from '../journalNetting';
import { parseInstant } from '../esiInstant';
import { shiftUtcDate, utcDay, utcDaysBetween } from '../localDay';
import { ESI_WALLET_WINDOW_DAYS } from '../wallet/archiveCoverage';

export type CashFlowDays = 7 | 30 | 90 | 365;

export interface CashFlow {
  earned: number;
  spent: number;
  net: number;
  perDay: number;
  days: JournalDayFlow[];
  earnedBefore: number | null;
  coveredFrom: string | null;
  partial: boolean;
}

function oldestDays(rows: readonly JournalRow[]): string[] {
  const oldest = new Map<number | undefined, string>();
  for (const row of rows) {
    const at = parseInstant(row.date);
    if (at === null) continue;
    const day = utcDay(at);
    const held = oldest.get(row.characterId);
    if (held === undefined || day < held) oldest.set(row.characterId, day);
  }
  return [...oldest.values()].sort();
}

function daysOnRecord(oldestDay: string | undefined, length: number, today: string): number {
  const recorded = oldestDay === undefined ? 0 : utcDaysBetween(oldestDay, today) + 1;
  return Math.min(length, Math.max(ESI_WALLET_WINDOW_DAYS, recorded));
}

export function cashFlow(
  rows: readonly JournalRow[],
  length: CashFlowDays,
  today: string
): CashFlow {
  const from = shiftUtcDate(today, -(length - 1));
  const days = journalDailyFlow(rows, { from, to: today });
  const earned = days.reduce((sum, day) => sum + day.in, 0);
  const spent = days.reduce((sum, day) => sum + day.out, 0);

  const starts = oldestDays(rows);
  const coveredFrom = starts[starts.length - 1] ?? null;

  const beforeFrom = shiftUtcDate(from, -length);
  const earnedBefore =
    coveredFrom !== null && coveredFrom <= beforeFrom
      ? journalDailyFlow(rows, { from: beforeFrom, to: shiftUtcDate(from, -1) }).reduce(
          (sum, day) => sum + day.in,
          0
        )
      : null;

  return {
    earned,
    spent,
    net: earned - spent,
    perDay: earned / daysOnRecord(starts[0], length, today),
    days,
    earnedBefore,
    coveredFrom,
    partial: coveredFrom !== null && coveredFrom > from,
  };
}
