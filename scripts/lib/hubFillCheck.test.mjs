import { describe, expect, it } from 'vitest';
import {
  isUsableDay,
  rankCorrelation,
  sampleTypes,
  summarize,
  toWindows,
  typeDays,
  windowStats,
} from './hubFillCheck.mjs';

const side = (units, price = 1, vanishedUnits = 0) => [
  units,
  units * price,
  units > 0 ? 1 : 0,
  0,
  0,
  0,
  vanishedUnits > 0 ? 1 : 0,
  vanishedUnits,
];
const day = (date, types, spanMinutes = 1440) => ({ day: date, spanMinutes, types });
const esi = (volume) => ({ volume });

describe('isUsableDay', () => {
  it('needs at least half the day covered', () => {
    expect(isUsableDay(day('2026-12-03', {}, 719))).toBe(false);
    expect(isUsableDay(day('2026-12-03', {}, 720))).toBe(true);
  });

  it('rejects a missing or malformed day', () => {
    expect(isUsableDay(null)).toBe(false);
    expect(isUsableDay({ day: '2026-12-03', spanMinutes: 1440 })).toBe(false);
  });
});

describe('sampleTypes', () => {
  it('spreads the sample over the ISK ranking of types filled on both sides', () => {
    const types = { 9: [side(5), side(0)] };
    for (let id = 1; id <= 6; id += 1) types[id] = [side(70 - id * 10), side(1)];
    expect(sampleTypes([day('2026-12-03', types)], 3)).toEqual([1, 3, 5]);
  });

  it('leaves out PLEX, which trades outside the regional history', () => {
    const days = [day('2026-12-03', { 44992: [side(9), side(9)], 2: [side(1), side(1)] })];
    expect(sampleTypes(days, 10)).toEqual([2]);
  });

  it('counts a side filled on any day', () => {
    const days = [
      day('2026-12-03', { 1: [side(5), side(0)] }),
      day('2026-12-04', { 1: [side(0), side(5)] }),
    ];
    expect(sampleTypes(days, 10)).toEqual([1]);
  });
});

describe('typeDays', () => {
  it('reads a day without the type or without a trade as zero', () => {
    const rows = typeDays([day('2026-12-03', {}, 720)], 7, new Map());
    expect(rows).toEqual([
      { coverage: 0.5, sell: 0, buy: 0, sellIsk: 0, buyIsk: 0, vanished: 0, volume: 0 },
    ]);
  });
});

describe('windowStats', () => {
  it('scales per-day fills by covered minutes and averages volume over calendar days', () => {
    const days = [
      day('2026-12-03', { 7: [side(30, 10, 5), side(10, 8)] }, 720),
      day('2026-12-04', { 7: [side(30, 10), side(10, 8)] }, 1440),
    ];
    const history = new Map([
      ['2026-12-03', esi(100)],
      ['2026-12-04', esi(60)],
    ]);
    const stats = windowStats(typeDays(days, 7, history));
    expect(stats.sellPerDay).toBeCloseTo(40);
    expect(stats.buyPerDay).toBeCloseTo(40 / 3);
    expect(stats.slowerPerDay).toBeCloseTo(40 / 3);
    expect(stats.share).toBeCloseTo(0.5);
    expect(stats.vanished).toBe(5);
    expect(stats.over).toBe(false);
    expect(stats.sellAboveBuy).toBe(true);
  });

  it('has no price order when a side is missing', () => {
    const days = [day('2026-12-03', { 7: [side(3, 30), side(0)] })];
    const stats = windowStats(typeDays(days, 7, new Map()));
    expect(stats.share).toBeNull();
    expect(stats.over).toBe(true);
    expect(stats.sellAboveBuy).toBeNull();
  });
});

describe('toWindows', () => {
  it('keeps only whole windows, dropping the oldest days', () => {
    expect(toWindows([1, 2, 3, 4, 5], 2)).toEqual([
      [2, 3],
      [4, 5],
    ]);
  });
});

describe('rankCorrelation', () => {
  it('is 1 for the same order and -1 for the reverse', () => {
    expect(rankCorrelation([1, 2, 3], [10, 20, 30])).toBeCloseTo(1);
    expect(rankCorrelation([1, 2, 3], [30, 20, 10])).toBeCloseTo(-1);
  });

  it('gives tied values their mean rank', () => {
    expect(rankCorrelation([1, 1, 2], [5, 5, 9])).toBeCloseTo(1);
  });
});

describe('summarize', () => {
  const week = (sell, buy, volume) =>
    windowStats(
      typeDays(
        [day('2026-12-03', { 7: [side(sell), side(buy)] })],
        7,
        new Map([['2026-12-03', esi(volume)]])
      )
    );

  it('counts over-counts and week to week change of the slower side', () => {
    const summary = summarize([
      [week(10, 10, 100), week(30, 30, 100)],
      [week(90, 40, 100), week(90, 20, 400)],
    ]);
    expect(summary.windows).toBe(4);
    expect(summary.overRate).toBeCloseTo(0.25);
    expect(summary.shareMedian).toBeCloseTo(0.44);
    expect(summary.pooledShare).toBeCloseTo(320 / 700);
    expect(summary.pooledUpperShare).toBeCloseTo(320 / 700);
    expect(summary.slowerChangeMedian).toBeCloseTo(1.25);
    expect(summary.bothSidesRate).toBe(1);
    expect(summary.lostRowRate).toBe(0);
  });

  it('ranks only the rows that exist in both weeks', () => {
    const summary = summarize([
      [week(10, 10, 100), week(20, 20, 100)],
      [week(30, 30, 100), week(40, 40, 100)],
      [week(50, 50, 100), week(50, 0, 100)],
      [week(5, 0, 100), week(90, 90, 100)],
    ]);
    expect(summary.slowerRankCorrelation).toBeCloseTo(1);
    expect(summary.lostRowRate).toBeCloseTo(1 / 3);
  });
});
