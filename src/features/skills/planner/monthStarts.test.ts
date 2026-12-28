import { describe, it, expect } from 'vitest';
import '@/i18n';
import { monthStarts } from './monthStarts';
import type { MergedRow } from './queueRows';

const DAY = 86_400;
const row = (id: string, days: number): MergedRow => ({
  kind: 'entry',
  id,
  entry: { skillTypeID: 1, targetLevel: 1 },
  seconds: 0,
  cumulativeSeconds: days * DAY,
  steps: [],
  stepIndices: [],
});
const start = new Date('2027-01-01T12:00:00Z');

describe('monthStarts', () => {
  it('names the first row of each month rows finish in', () => {
    const starts = monthStarts([row('a', 1), row('b', 2), row('c', 40)], start, 'UTC');
    expect([...starts]).toEqual([
      ['a', 'January 2027'],
      ['c', 'February 2027'],
    ]);
  });

  it('adds no divider to a plan that finishes within one month, or has no start date', () => {
    expect(monthStarts([row('a', 1), row('b', 2)], start, 'UTC').size).toBe(0);
    expect(monthStarts([row('a', 1), row('c', 40)], undefined).size).toBe(0);
  });
});
