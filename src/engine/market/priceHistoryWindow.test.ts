import { describe, expect, it } from 'vitest';
import { calendarDates, filterDateWindow, rangeWindow, windowIndices } from './priceHistoryWindow';

const NOW = new Date('2026-08-05T12:00:00Z');

describe('rangeWindow', () => {
  it('ends today and reaches back the range’s days', () => {
    expect(rangeWindow('30d', '2025-07-01', NOW)).toEqual({
      from: '2026-07-06',
      to: '2026-08-05',
    });
  });

  it('starts All at the first day on record', () => {
    expect(rangeWindow('all', '2025-07-01', NOW)).toEqual({
      from: '2025-07-01',
      to: '2026-08-05',
    });
  });
});

describe('filterDateWindow', () => {
  it('keeps both ends', () => {
    const points = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'].map((date) => ({
      date,
    }));
    expect(filterDateWindow(points, { from: '2026-01-02', to: '2026-01-03' })).toEqual([
      { date: '2026-01-02' },
      { date: '2026-01-03' },
    ]);
  });
});

describe('calendarDates', () => {
  it('lists every day, trading or not', () => {
    expect(calendarDates('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });

  it('is empty when the ends cross', () => {
    expect(calendarDates('2026-03-02', '2026-03-01')).toEqual([]);
  });
});

describe('windowIndices', () => {
  const dates = calendarDates('2026-01-01', '2026-01-10');

  it('finds the window inside the calendar', () => {
    expect(windowIndices(dates, { from: '2026-01-03', to: '2026-01-05' })).toEqual([2, 4]);
  });

  it('clamps a window that reaches past either end', () => {
    expect(windowIndices(dates, { from: '2025-01-01', to: '2027-01-01' })).toEqual([0, 9]);
  });

  it('sits on the last day when the window is newer than all data', () => {
    expect(windowIndices(dates, { from: '2026-02-01', to: '2026-02-05' })).toEqual([9, 9]);
  });
});
