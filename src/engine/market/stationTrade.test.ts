import { describe, expect, it } from 'vitest';
import { ZERO_STANDINGS } from './standings';
import { stationTradeRow, stationTradeSlots, type StationTradeInput } from './stationTrade';

const input: StationTradeInput = {
  bestSell: 1000,
  bestBuy: 500,
  week: {
    spanMinutes: 7 * 1440,
    sellUnits: 140,
    sellIsk: 140 * 1200,
    buyUnits: 70,
    buyIsk: 70 * 450,
    reprices: 35,
  },
  fees: { accountingLevel: 0, brokerRelationsLevel: 0, standing: ZERO_STANDINGS },
  itemBudget: null,
};

describe('stationTradeRow', () => {
  it('bids a tick over the best buy and asks a tick under the best sell, after fees', () => {
    const row = stationTradeRow(input)!;
    expect(row.buyAt).toBe(500.1);
    expect(row.sellAt).toBe(999.9);
    expect(row.profitPerUnit).toBeCloseTo(999.9 * (1 - 0.075 - 0.03) - 500.1 * 1.03, 6);
    expect(row.marginPct).toBeCloseTo((row.profitPerUnit / 500.1) * 100, 6);
  });

  it('reads per-day figures from the covered time, capped by the slower side', () => {
    const row = stationTradeRow({ ...input, week: { ...input.week, spanMinutes: 3.5 * 1440 } })!;
    expect(row.soldPerDay).toBeCloseTo(40, 6);
    expect(row.boughtPerDay).toBeCloseTo(20, 6);
    expect(row.repricesPerDay).toBeCloseTo(10, 6);
    expect(row.unitsPerDay).toBeCloseTo(20, 6);
  });

  it('never assumes a sale above what the week actually sold for', () => {
    const row = stationTradeRow({ ...input, week: { ...input.week, sellIsk: 140 * 700 } })!;
    expect(row.sellAt).toBe(700);
  });

  it('never assumes a purchase below what the week actually paid', () => {
    const row = stationTradeRow({ ...input, week: { ...input.week, buyIsk: 70 * 800 } })!;
    expect(row.buyAt).toBe(800);
  });

  it('gives the dearest buy price that does not lose', () => {
    const { maxBuy, sellAt } = stationTradeRow(input)!;
    const net = sellAt * (1 - 0.075 - 0.03);
    expect(maxBuy * 1.03).toBeLessThanOrEqual(net);
    expect((maxBuy + 0.1) * 1.03).toBeGreaterThan(net);
  });

  it('caps units by what the item budget buys, and drops an item it cannot buy once', () => {
    expect(stationTradeRow({ ...input, itemBudget: 2000 })!.unitsPerDay).toBe(3);
    expect(stationTradeRow({ ...input, itemBudget: 400 })).toBeNull();
  });

  it('charges the minimum broker fee on a small order', () => {
    const row = stationTradeRow({ ...input, itemBudget: 600 })!;
    expect(row.profitPerDay).toBeCloseTo(999.9 * (1 - 0.075) - 100 - 500.1 - 100, 6);
  });

  it('drops a spread of more than ten times the buy price as a bait listing', () => {
    const week = { ...input.week, sellIsk: 140 * 9000, buyIsk: 70 * 500 };
    expect(stationTradeRow({ ...input, bestSell: 9000, week })).toBeNull();
    expect(stationTradeRow({ ...input, bestSell: 5000, week })).not.toBeNull();
  });

  it('gives no row without a fill on both sides, both books, or a profit', () => {
    expect(stationTradeRow({ ...input, week: { ...input.week, sellUnits: 0 } })).toBeNull();
    expect(stationTradeRow({ ...input, week: { ...input.week, buyUnits: 0 } })).toBeNull();
    expect(stationTradeRow({ ...input, bestSell: null })).toBeNull();
    expect(stationTradeRow({ ...input, bestBuy: null })).toBeNull();
    expect(stationTradeRow({ ...input, bestBuy: 950 })).toBeNull();
  });
});

describe('stationTradeSlots', () => {
  it('needs a buy and a sell order per item, and splits the budget evenly', () => {
    expect(stationTradeSlots(11, 100)).toEqual({ items: 5, itemBudget: 20 });
    expect(stationTradeSlots(11, null)).toEqual({ items: 5, itemBudget: null });
    expect(stationTradeSlots(1, 100)).toEqual({ items: 0, itemBudget: 100 });
  });
});
