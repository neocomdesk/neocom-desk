import { describe, expect, it } from 'vitest';
import {
  SNOOZE_MS,
  parseSnoozeMap,
  pruneExpired,
  snoozeEntries,
  tomorrowMorning,
  withoutSnoozed,
} from './snooze';

const NOW = 1_000_000;

describe('snoozeEntries', () => {
  it('keys each listed alert and keeps what was there', () => {
    expect(SNOOZE_MS).toBe(60 * 60 * 1000);
    expect(snoozeEntries({ 'entry:a': 5 }, ['b', 'c'], NOW)).toEqual({
      'entry:a': 5,
      'entry:b': NOW,
      'entry:c': NOW,
    });
  });
});

describe('tomorrowMorning', () => {
  it('is 09:00 local on the next day, even just after midnight', () => {
    const at = new Date(2026, 2, 7, 0, 30).getTime();
    expect(tomorrowMorning(at)).toBe(new Date(2026, 2, 8, 9, 0).getTime());
  });
});

describe('withoutSnoozed', () => {
  it('hides only the snoozed alerts, strictly before their deadline', () => {
    const rows = [{ id: 'a' }, { id: 'b' }];
    const map = { 'entry:a': NOW + 1 };
    expect(withoutSnoozed(rows, map, NOW).map((r) => r.id)).toEqual(['b']);
    expect(withoutSnoozed(rows, map, NOW + 1)).toHaveLength(2);
  });
});

describe('pruneExpired', () => {
  it('drops expired keys', () => {
    expect(pruneExpired({ 'entry:a': NOW - 1, 'entry:b': NOW + 1 }, NOW)).toEqual({
      'entry:b': NOW + 1,
    });
  });
});

describe('parseSnoozeMap', () => {
  it('keeps numeric values and rejects garbage', () => {
    expect(parseSnoozeMap({ a: 5, b: 'x', c: Number.NaN })).toEqual({ a: 5 });
    expect(parseSnoozeMap(null)).toBeNull();
    expect(parseSnoozeMap([1])).toBeNull();
  });
});
