import { describe, expect, it } from 'vitest';
import { chartPriceDomain, type ChartRow } from './priceHistoryDomain';

describe('chartPriceDomain', () => {
  const rows = [
    { lowest: 8, highest: 14, average: 10, comparison: {}, buy: {}, sell: {} },
    { lowest: 11, highest: 13, average: 12, comparison: {}, buy: {}, sell: {} },
  ] as unknown as ChartRow[];
  const plotted = {
    range: true,
    average: true,
    movingAverage: false,
    comparisonIds: [],
    open: [],
  };

  it('spans the traded range while it is shown', () => {
    expect(chartPriceDomain(rows, plotted)).toEqual([8, 14]);
  });

  it('rescales to the lines still shown once the traded range is hidden', () => {
    expect(chartPriceDomain(rows, { ...plotted, range: false })).toEqual([10, 12]);
  });

  it('falls back to a unit domain when nothing priced is shown', () => {
    expect(chartPriceDomain(rows, { ...plotted, range: false, average: false })).toEqual([0, 1]);
  });
});

describe('chartPriceDomain with an odd trade', () => {
  const day = (lowest: number, highest: number) =>
    ({ lowest, highest, average: 100, comparison: {}, buy: {}, sell: {} }) as unknown as ChartRow;
  const plotted = {
    range: true,
    average: true,
    movingAverage: false,
    comparisonIds: [],
    open: [],
  };
  const calm = Array.from({ length: 29 }, () => day(95, 105));

  it('fits the bulk of the prices and lets a far wick run off', () => {
    expect(chartPriceDomain([...calm, day(11, 191)], plotted)).toEqual([95, 105]);
  });

  it('keeps an extreme that sits close to the rest', () => {
    expect(chartPriceDomain([...calm, day(94, 106)], plotted)).toEqual([94, 106]);
  });

  it('never clips a drawn line', () => {
    const spike = { ...day(95, 105), average: 300 } as ChartRow;
    expect(chartPriceDomain([...calm, spike], plotted)).toEqual([95, 300]);
  });
});
