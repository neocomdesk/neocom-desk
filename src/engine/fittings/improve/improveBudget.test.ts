import { describe, expect, it } from 'vitest';
import { suggestedIskBudget } from './improveBudget';

describe('suggestedIskBudget', () => {
  it('leaves a quarter of the fit price as room to improve', () => {
    expect(suggestedIskBudget(100_000_000)).toBe(125_000_000);
  });

  it('leaves at least 5M on a cheap fit', () => {
    expect(suggestedIskBudget(1_200_000)).toBe(6_200_000);
  });

  it('rounds up to three figures, never under the fit price', () => {
    expect(suggestedIskBudget(101_234_567)).toBe(127_000_000);
    expect(suggestedIskBudget(2_345_678_901)).toBe(2_940_000_000);
  });

  it('suggests nothing without a price', () => {
    expect(suggestedIskBudget(0)).toBeNull();
    expect(suggestedIskBudget(null)).toBeNull();
  });
});
