import { describe, expect, it } from 'vitest';
import { extractionProfitHistory, farmMonth, monthlyExtractions } from './skillFarm';

describe('monthlyExtractions', () => {
  it('is thirty days of training in Skill Extractor chunks', () => {
    expect(monthlyExtractions(20_000_000, 2_700)).toBeCloseTo(3.888);
  });

  it('only counts SP above the 5,000,000 floor', () => {
    expect(monthlyExtractions(4_000_000, 2_000)).toBeCloseTo(0.88);
    expect(monthlyExtractions(1_000_000, 2_000)).toBe(0);
  });
});

describe('farmMonth', () => {
  const input = {
    extractions: 4,
    net: 200,
    extractorPrice: 500,
    plexPrice: 5,
    plexCost: 500,
  };

  it('takes the extractors and the PLEX cost off the injectors sold', () => {
    expect(farmMonth(input)).toEqual({
      revenue: 2_800,
      extractorCost: 2_000,
      plexIsk: 2_500,
      profit: -1_700,
      breakEvenPlex: 1.6,
    });
  });

  it('has no break-even price when extracting itself loses', () => {
    expect(farmMonth({ ...input, net: -10 }).breakEvenPlex).toBeNull();
  });

  it('leaves what it cannot price blank', () => {
    expect(farmMonth({ ...input, plexPrice: null })).toMatchObject({
      plexIsk: null,
      profit: null,
      breakEvenPlex: 1.6,
    });
    expect(farmMonth({ ...input, net: null })).toMatchObject({
      revenue: null,
      profit: null,
      breakEvenPlex: null,
    });
    expect(farmMonth({ ...input, extractions: null })).toMatchObject({
      extractorCost: null,
      profit: null,
    });
  });
});

describe('extractionProfitHistory', () => {
  const day = (date: string, average: number) => ({
    date,
    average,
    highest: average,
    lowest: average,
    volume: 1,
    orderCount: 1,
  });
  const noFees = {
    accountingLevel: 0,
    brokerRelationsLevel: 0,
    standing: { factionStanding: 0, corpStanding: 0 },
  };

  it('nets each day both traded, after fees on the injector', () => {
    const history = extractionProfitHistory(
      [day('2026-01-01', 1_000_000_000), day('2026-01-02', 1_000_000_000)],
      [day('2026-01-02', 400_000_000)],
      noFees
    );
    expect(history.map((p) => p.date)).toEqual(['2026-01-02']);
    expect(history[0]!.average).toBeLessThan(600_000_000);
    expect(history[0]!.average).toBeGreaterThan(400_000_000);
  });
});
