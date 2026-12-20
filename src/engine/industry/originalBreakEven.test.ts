import { describe, expect, it } from 'vitest';
import { originalBreakEven } from './originalBreakEven';

const BASE = {
  price: 2_000_000,
  copyPricePerRun: 20_000,
  copyJobFee: 229,
  build: { profit: 6_000_000, blueprintCost: 1_000_000, runs: 10 },
  inventionCostPerRun: 55_000,
};

describe('originalBreakEven', () => {
  it('counts attempts against buying copies, and built runs against profit', () => {
    expect(originalBreakEven(BASE)).toEqual({ attempts: 102, builtRuns: 4 });
  });

  it('never beats copies that cost no more than the copy job', () => {
    expect(originalBreakEven({ ...BASE, copyPricePerRun: 229 }).attempts).toBeNull();
  });

  it('says nothing for an unknown price, or a build that loses money', () => {
    expect(originalBreakEven({ ...BASE, price: null })).toEqual({
      attempts: null,
      builtRuns: null,
    });
    expect(originalBreakEven({ ...BASE, inventionCostPerRun: 800_000 }).builtRuns).toBeNull();
    expect(originalBreakEven({ ...BASE, copyJobFee: null }).attempts).toBeNull();
  });
});
