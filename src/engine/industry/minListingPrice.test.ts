import { describe, expect, it } from 'vitest';
import { outbidPrice, undercutPrice } from '@/engine/market/priceTick';
import { brokerFee, salesTax } from './fees';
import { profitOnBasis } from './profitBasis';
import { minListingPrice, type MinListingPriceInput } from './minListingPrice';

const base: MinListingPriceInput = {
  totalCost: 1_000_000,
  quantity: 100,
  targetMarginPct: 10,
  accountingLevel: 0,
  brokerRelationsLevel: 0,
};

function marginAt(price: number, input: MinListingPriceInput): number {
  const revenue = price * input.quantity;
  const s = input.standing;
  const tax = salesTax(revenue, input.accountingLevel, s?.feeDiscountFactor);
  const broker = brokerFee(
    revenue,
    input.brokerRelationsLevel,
    s?.factionStanding,
    s?.corpStanding,
    s?.safetyTaxPct,
    s?.feeDiscountFactor
  );
  return ((revenue - tax - broker - (input.totalCost ?? 0)) / revenue) * 100;
}

function expectLowestTick(input: MinListingPriceInput): number {
  const solved = minListingPrice(input);
  if (!solved.ok) throw new Error(solved.reason);
  expect(marginAt(solved.price, input)).toBeGreaterThanOrEqual(input.targetMarginPct);
  expect(solved.marginPct).toBe(marginAt(solved.price, input));
  const previous = undercutPrice(solved.price);
  if (previous !== null) {
    expect(marginAt(previous, input)).toBeLessThan(input.targetMarginPct);
  }
  return solved.price;
}

describe('minListingPrice', () => {
  it.each([0, 0.5, 10, 25, 60, 89])('returns the lowest tick meeting %s%%', (targetMarginPct) => {
    expectLowestTick({ ...base, targetMarginPct });
  });

  it('covers the 100 ISK broker minimum on a cheap job', () => {
    const price = expectLowestTick({ ...base, totalCost: 500, quantity: 10, targetMarginPct: 0 });
    expect(price * 10).toBeGreaterThanOrEqual((500 + 100) / (1 - 0.075));
  });

  it('steps correctly across a power-of-ten tick boundary', () => {
    for (let cost = 8_900; cost <= 9_100; cost += 1) {
      expectLowestTick({ ...base, totalCost: cost * 100, targetMarginPct: 0 });
    }
    expect(outbidPrice(9999)).toBe(10000);
  });

  it('applies skills, standings, discount and safety tax', () => {
    const skilled = {
      ...base,
      accountingLevel: 5,
      brokerRelationsLevel: 5,
      standing: {
        factionStanding: 8,
        corpStanding: 6,
        safetyTaxPct: 2,
        feeDiscountFactor: 0.9,
      },
    };
    expectLowestTick(skilled);
    expectLowestTick({ ...skilled, standing: { ...skilled.standing, safetyTaxPct: 0 } });
  });

  it.each([
    ['instant', 180_000],
    ['order', 240_000],
  ])('meets the target on profitBasis with %s owned stock charged', (_basis, ownedSellNet) => {
    const solved = minListingPrice({ ...base, totalCost: (base.totalCost ?? 0) + ownedSellNet });
    if (!solved.ok) throw new Error(solved.reason);
    const marginOnBasis = (price: number) => {
      const revenue = price * base.quantity;
      const net = revenue - salesTax(revenue, 0) - brokerFee(revenue, 0);
      return profitOnBasis('sellValue', {
        result: {
          profit: net - 1_000_000,
          revenue,
          marginPct: null,
          iskPerHour: null,
          breakEvenPrice: null,
          totalCost: 1_000_000,
          seconds: 3600,
        },
        ownedSellNet,
        productQuantity: base.quantity,
        productUnitPrice: price,
        accountingLevel: 0,
        brokerRelationsLevel: 0,
      }).marginPct!;
    };
    expect(marginOnBasis(solved.price)).toBeGreaterThanOrEqual(10);
    expect(marginOnBasis(undercutPrice(solved.price)!)).toBeLessThan(10);
  });

  it('gives a reason when it cannot solve', () => {
    const reason = (over: Partial<MinListingPriceInput>) => {
      const solved = minListingPrice({ ...base, ...over });
      return solved.ok ? null : solved.reason;
    };
    expect(reason({ totalCost: null })).toBe('missingCosts');
    expect(reason({ quantity: 0 })).toBe('noOutput');
    expect(reason({ targetMarginPct: -1 })).toBe('invalidTarget');
    expect(reason({ targetMarginPct: 100 })).toBe('invalidTarget');
    expect(reason({ targetMarginPct: Number.NaN })).toBe('invalidTarget');
    expect(reason({ targetMarginPct: 89.5 })).toBe('unreachable');
    expect(reason({ targetMarginPct: 95 })).toBe('unreachable');
  });
});
