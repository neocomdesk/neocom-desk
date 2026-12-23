import { describe, it, expect } from 'vitest';
import { hubBooks } from './hubBooks';

const PRICES = { prices: { 1: 100, 2: 50 }, buyPrices: { 1: 90 } };

describe('hubBooks', () => {
  it('sells at the bid where the hub has one and the ask where it does not', () => {
    const books = hubBooks(PRICES, 3);
    expect(books.prices).toEqual({ 1: 100, 2: 50 });
    expect(books.revenuePrices).toEqual({ 1: 90, 2: 50 });
  });

  it('charges sales tax at the Accounting level, Accounting 0 when unknown', () => {
    expect(hubBooks(PRICES, 5).salesTaxPct).toBeLessThan(hubBooks(PRICES, null).salesTaxPct);
  });

  it('halves the sales tax under a hub fee discount', () => {
    expect(hubBooks(PRICES, 5, 0.5).salesTaxPct).toBeCloseTo(
      hubBooks(PRICES, 5).salesTaxPct / 2,
      12
    );
  });
});
