import { describe, it, expect } from 'vitest';
import {
  SP_EXTRACTION_FLOOR_SP,
  extractableSp,
  extractionNet,
  extractionTotalIsk,
  readyExtractionTotals,
  extractorCount,
  isSpExtractionReady,
} from './spExtraction';

describe('extractableSp', () => {
  it('is zero at or below the floor', () => {
    expect(extractableSp(SP_EXTRACTION_FLOOR_SP)).toBe(0);
    expect(extractableSp(SP_EXTRACTION_FLOOR_SP - 1)).toBe(0);
    expect(extractableSp(0)).toBe(0);
  });

  it('is the amount above the floor', () => {
    expect(extractableSp(SP_EXTRACTION_FLOOR_SP + 500_000)).toBe(500_000);
    expect(extractableSp(6_000_000)).toBe(1_000_000);
  });
});

describe('isSpExtractionReady', () => {
  it('is false for a fresh character nowhere near the floor', () => {
    expect(isSpExtractionReady(1_000_000, 500_000)).toBe(false);
  });

  it('is false just below the floor plus one chunk', () => {
    expect(isSpExtractionReady(SP_EXTRACTION_FLOOR_SP + 499_999, 500_000)).toBe(false);
  });

  it('is true once extractable SP reaches the threshold', () => {
    expect(isSpExtractionReady(SP_EXTRACTION_FLOOR_SP + 500_000, 500_000)).toBe(true);
  });

  it('respects a custom (higher) threshold', () => {
    expect(isSpExtractionReady(SP_EXTRACTION_FLOOR_SP + 999_999, 1_000_000)).toBe(false);
    expect(isSpExtractionReady(SP_EXTRACTION_FLOOR_SP + 1_000_000, 1_000_000)).toBe(true);
  });
});

describe('extractorCount', () => {
  it('counts whole extractors above the floor', () => {
    expect(extractorCount(SP_EXTRACTION_FLOOR_SP + 1_250_000)).toBe(2);
  });

  it('is zero at or below the floor', () => {
    expect(extractorCount(SP_EXTRACTION_FLOOR_SP)).toBe(0);
    expect(extractorCount(1_000_000)).toBe(0);
  });

  it('steps at each 500k chunk above 5M SP', () => {
    expect(extractorCount(5_499_999)).toBe(0);
    expect(extractorCount(5_500_000)).toBe(1);
    expect(extractorCount(5_999_999)).toBe(1);
  });
});

describe('extractionNet', () => {
  const baseRates = {
    accountingLevel: 0,
    brokerRelationsLevel: 0,
    standing: { factionStanding: 0, corpStanding: 0 },
  };

  it('takes sales tax and broker fee off the injector sell, then the extractor cost', () => {
    expect(extractionNet(1_000_000, 300_000, baseRates)).toBeCloseTo(595_000);
  });

  it("uses the pilot's Accounting, Broker Relations and standings", () => {
    const skilled = {
      accountingLevel: 5,
      brokerRelationsLevel: 5,
      standing: { factionStanding: 10, corpStanding: 10 },
    };
    expect(extractionNet(1_000_000, 300_000, skilled)).toBeCloseTo(656_250);
  });

  it('keeps a negative net as is', () => {
    expect(extractionNet(1_000, 900, baseRates)).toBeCloseTo(-5);
  });

  it('is null when either price is missing, never 0', () => {
    expect(extractionNet(null, 300, baseRates)).toBeNull();
    expect(extractionNet(900, null, baseRates)).toBeNull();
  });
});

describe('readyExtractionTotals', () => {
  it('sums each pilot net by count and keeps the low and high per extraction', () => {
    expect(
      readyExtractionTotals([
        { net: 600, count: 2 },
        { net: 500, count: 1 },
      ])
    ).toEqual({ total: 1_700, low: 500, high: 600 });
  });

  it('is null when any net is unknown or there is nothing ready', () => {
    expect(
      readyExtractionTotals([
        { net: 600, count: 2 },
        { net: null, count: 1 },
      ])
    ).toBeNull();
    expect(readyExtractionTotals([])).toBeNull();
  });
});

describe('extractionTotalIsk', () => {
  it('multiplies the net by the whole extractors the SP fills', () => {
    expect(extractionTotalIsk(SP_EXTRACTION_FLOOR_SP + 1_200_000, 600)).toBe(1_200);
  });

  it('is 0 with no extractor ready, and null when unpriced', () => {
    expect(extractionTotalIsk(SP_EXTRACTION_FLOOR_SP, 600)).toBe(0);
    expect(extractionTotalIsk(SP_EXTRACTION_FLOOR_SP + 1_000_000, null)).toBeNull();
  });
});
