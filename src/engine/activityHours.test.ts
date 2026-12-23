import { describe, expect, it } from 'vitest';
import { busiestHour, hoursInRange, rotateWeek, shareInHours } from './activityHours';

const quietWeek = () => Array.from({ length: 7 }, () => Array<number>(24).fill(0));

describe('rotateWeek', () => {
  it('leaves UTC alone', () => {
    const week = quietWeek();
    week[3]![5] = 9;
    expect(rotateWeek(week, 0)).toEqual(week);
  });

  it('moves early Sunday UTC back to Saturday evening in Central time (UTC-6)', () => {
    const week = quietWeek();
    week[0]![2] = 7;
    const local = rotateWeek(week, -360);
    expect(local[6]![20]).toBe(7);
    expect(local[0]![2]).toBe(0);
  });

  it('moves late Saturday UTC on to Sunday in India (UTC+5:30), by whole hours', () => {
    const week = quietWeek();
    week[6]![22] = 4;
    expect(rotateWeek(week, 330)[0]![3]).toBe(4);
  });
});

describe('busiestHour', () => {
  it('finds the weekday and hour with the most kills', () => {
    const week = quietWeek();
    week[2]![10] = 3;
    week[5]![19] = 8;
    expect(busiestHour(week)).toEqual({ day: 5, hour: 19, count: 8 });
  });

  it('is null when nothing died', () => {
    expect(busiestHour(quietWeek())).toBeNull();
  });
});

describe('hoursInRange', () => {
  it('lists the hours from start up to end', () => {
    expect([...hoursInRange({ start: 19, end: 23 })]).toEqual([19, 20, 21, 22]);
  });

  it('wraps past midnight', () => {
    expect([...hoursInRange({ start: 22, end: 2 })]).toEqual([22, 23, 0, 1]);
  });
});

describe('shareInHours', () => {
  it('rounds the share of kills inside the hours', () => {
    const counts = Array<number>(24).fill(0);
    counts[22] = 1;
    counts[3] = 2;
    expect(shareInHours(counts, hoursInRange({ start: 22, end: 2 }))).toEqual({
      inRange: 1,
      total: 3,
      share: 33,
    });
  });

  it('is zero with no kills', () => {
    expect(shareInHours(Array<number>(24).fill(0), new Set([1]))).toEqual({
      inRange: 0,
      total: 0,
      share: 0,
    });
  });
});
