import { describe, expect, it } from 'vitest';
import { getTradeHub } from '@/market/hubs';
import { computeLoyaltyOfferRows } from './offerRows';
import { redemptionsAffordable, withLpOf, withLpRows, WITH_LP_ROWS } from './withLp';
import { parseTypedLp, withTypedLp } from './typedLp';
import { EMPTY_BLUEPRINT_CATALOG } from '@/features/industry/blueprintCatalog';
import type { RedemptionContext } from './redemptionInput';

const hub = getTradeHub('jita')!;

const rowsFor = (count: number) =>
  computeLoyaltyOfferRows({
    offers: Array.from({ length: count }, (_, i) => ({
      offer_id: i + 1,
      type_id: 34,
      quantity: 10,
      lp_cost: 1_000,
      isk_cost: i,
      required_items: [],
    })),
    catalog: EMPTY_BLUEPRINT_CATALOG,
    hubPrices: { 34: 100 },
    adjustedPrices: {},
    systemCostIndex: 0,
    skills: {},
    materialSourcing: undefined,
    liquidationBasis: 'order',
    playerLp: 5_500,
    sellsPerDayByType: { 34: 25 },
  });

const context: RedemptionContext = {
  catalog: EMPTY_BLUEPRINT_CATALOG,
  hub,
  priceBasis: 'sell',
  skills: {},
  standing: undefined,
  playerLp: 5_500,
  jumps: undefined,
};

describe('with your LP', () => {
  it('counts whole redemptions only', () => {
    expect(redemptionsAffordable(5_500, 1_000)).toBe(5);
    expect(redemptionsAffordable(999, 1_000)).toBe(0);
    expect(redemptionsAffordable(null, 1_000)).toBe(0);
    expect(redemptionsAffordable(5_500, 0)).toBe(0);
  });

  it('prices every affordable redemption and the days it takes to sell them', () => {
    const [row] = rowsFor(1);
    const value = withLpOf(row, () => undefined, context);
    expect(value.redemptions).toBe(5);
    expect(value.units).toBe(50);
    expect(value.daysToSell).toBe(2);
    expect(value.profit).toBeGreaterThan(row.profit.profit! * 4);
  });

  it('reads only the best affordable offers', () => {
    const rows = rowsFor(WITH_LP_ROWS + 5);
    expect(withLpRows(rows, 5_500)).toHaveLength(WITH_LP_ROWS);
    expect(withLpRows(rows, 5_500)[0].offer.offer_id).toBe(1);
    expect(withLpRows(rows, 10)).toEqual([]);
  });
});

describe('typed LP', () => {
  it('sets and clears one corporation without touching the others', () => {
    expect(withTypedLp({ 1: 5 }, '2', 9)).toEqual({ 1: 5, 2: 9 });
    expect(withTypedLp({ 1: 5, 2: 9 }, '2', null)).toEqual({ 1: 5 });
    expect(withTypedLp({ 1: 5 }, '1', 0)).toEqual({});
  });

  it('drops stored values that are not a positive whole number', () => {
    expect(parseTypedLp({ 1: 5, 2: -1, 3: 'x', 4: 1.5 })).toEqual({ 1: 5 });
    expect(parseTypedLp([1])).toBeNull();
  });
});
