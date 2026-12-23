import { describe, it, expect } from 'vitest';
import i18n from '@/i18n';
import type { ChainEstimateView } from './chainEstimateModel';
import { chainFacts } from './chainEstimateText';

const t = i18n.t.bind(i18n);

const view: ChainEstimateView = {
  typeId: 2869,
  iskPerDay: 4_262_069.4,
  unitsPerDay: 4.9,
  planets: ['barren', 'barren', 'temperate', 'gas', 'lava'],
  hostType: 'barren',
  m3PerWeek: 1_234.4,
  m3PerHaul: 529,
  haulDays: 3,
  ccLevel: 4,
  ccAssumed: true,
  rateSource: 'assumed',
  headsPerExtractor: 8,
  ratePerHour: 4_800,
};

describe('chain estimate facts', () => {
  const facts = (over: Partial<ChainEstimateView> = {}) =>
    Object.fromEntries(chainFacts(t, { ...view, ...over }).map(({ key, value }) => [key, value]));

  it('lists every assumption: planets, factory planet, CC level, rate, haul, market and what is left out', () => {
    expect(facts()).toEqual({
      planets: '2× Barren, Temperate, Gas, Lava',
      host: 'Barren',
      cc: 'Level 4, assumed',
      extractors: '8 heads each, 4,800 an hour, default rate',
      haul: expect.stringMatching(/^1,234 m³ a week, 529 m³ a trip · Every \d+ days$/),
      sale: 'Your sell market, after customs and tax',
      notCounted: 'Jumps between planets',
    });
  });

  it('says when the level and the rate are your own', () => {
    const own = facts({ ccAssumed: false, rateSource: 'measured' });
    expect(own.cc).toBe('Level 4');
    expect(own.extractors).toContain('as measured on yours');
  });
});
