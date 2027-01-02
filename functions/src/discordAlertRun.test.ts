import { describe, expect, it } from 'vitest';
import { reportFigures } from './discordAlertRun.js';
import { addDays } from './marketOpenPrices.js';

const LAST = '2027-01-01';
const of = (days: [number, number | null][]) =>
  reportFigures(
    days.map(([ago]) => addDays(LAST, -ago)),
    days.map(([, price]) => price)
  );

describe('reportFigures', () => {
  it('places the price inside the low and high of the last 90 days', () => {
    expect(
      of([
        [90, 1000],
        [89, 10],
        [1, 30],
        [0, 20],
      ])
    ).toBe('20 ISK, day -33.3%, 50% of 90 day range');
  });

  it('leaves out the day change when the day before is missing', () => {
    expect(
      of([
        [5, 10],
        [0, 20],
      ])
    ).toBe('20 ISK, 100% of 90 day range');
  });

  it('says a flat price is flat', () => {
    expect(of([[0, 20]])).toBe('20 ISK, flat over 90 days');
  });

  it('has nothing to say without a latest price', () => {
    expect(of([[0, null]])).toBeNull();
    expect(reportFigures([], [])).toBeNull();
  });
});
