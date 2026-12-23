import { describe, it, expect } from 'vitest';
import i18n from '@/i18n';
import type { ChainEstimateView } from './chainEstimateModel';
import { chainAssumptions } from './chainEstimateText';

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

describe('chain estimate wording', () => {
  it('says every assumption: planets, factory planet, CC level, rate, market and hauling cadence', () => {
    const text = chainAssumptions(t, view);
    expect(text).toContain('Assumes 5 planets (2× Barren, Temperate, Gas, Lava)');
    expect(text).toContain('factories on the Barren one');
    expect(text).toContain('level 4 Command Center (assumed');
    expect(text).toContain('8 heads pull about 4,800 units an hour');
    expect(text).toContain('your sell market');
    expect(text).toContain('1,234 m³ a week: 529 m³ a trip at your haul every 3 days');
  });
});
